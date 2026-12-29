-- =============================================================================
-- MasterHRMS Wave 4 Approved Additive Migration
-- Issues: FIX-054, FIX-056, FIX-061, FIX-063, FIX-065
-- Safety: 100% additive & idempotent (IF NOT EXISTS only; ZERO DROP/DELETE).
-- =============================================================================

BEGIN;

-- FIX-054: Native enforcement columns on attendance_policies
ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS enforcement_mode VARCHAR(16) NOT NULL DEFAULT 'WARN',
  ADD COLUMN IF NOT EXISTS geofence_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ip_restriction_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS qr_required BOOLEAN NOT NULL DEFAULT false;

-- FIX-056: Department hierarchy + real JobGrade master + Designation link
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS parent_id VARCHAR(36),
  ADD COLUMN IF NOT EXISTS head_employee_id VARCHAR(36);

CREATE INDEX IF NOT EXISTS idx_departments_tenant_parent ON departments (tenant_id, parent_id);

CREATE TABLE IF NOT EXISTS job_grades (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  rank INTEGER NOT NULL DEFAULT 1,
  min_ctc NUMERIC(14, 2) NOT NULL DEFAULT 0,
  max_ctc NUMERIC(14, 2) NOT NULL DEFAULT 0,
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_job_grades_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_job_grades_tenant_rank ON job_grades (tenant_id, rank);

ALTER TABLE designations
  ADD COLUMN IF NOT EXISTS job_grade_id VARCHAR(36),
  ADD COLUMN IF NOT EXISTS notice_period_days INTEGER;

-- FIX-061: Helpdesk SLA timestamps, CSAT & escalation rules table
ALTER TABLE helpdesk_tickets
  ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sla_breached_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_responded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS csat_rating INTEGER,
  ADD COLUMN IF NOT EXISTS csat_feedback TEXT;

CREATE INDEX IF NOT EXISTS idx_helpdesk_tickets_sla_due ON helpdesk_tickets (tenant_id, status, sla_due_at);

CREATE TABLE IF NOT EXISTS helpdesk_escalation_rules (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(100),
  priority VARCHAR(50),
  escalate_after_hours INTEGER NOT NULL DEFAULT 24,
  escalate_to_role VARCHAR(80) NOT NULL DEFAULT 'hr_admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_helpdesk_escalation_rules_tenant ON helpdesk_escalation_rules (tenant_id, is_active);

-- FIX-063: Saved custom report definitions
CREATE TABLE IF NOT EXISTS report_definitions (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  entity_source VARCHAR(80) NOT NULL,
  selected_fields_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  group_by_field VARCHAR(80),
  schedule_cron VARCHAR(60),
  recipients_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by VARCHAR(36),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_definitions_tenant ON report_definitions (tenant_id, is_active);

-- FIX-065: Canonical RoleTemplate catalog using module.resource.action codes
CREATE TABLE IF NOT EXISTS role_templates (
  id VARCHAR(36) PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
