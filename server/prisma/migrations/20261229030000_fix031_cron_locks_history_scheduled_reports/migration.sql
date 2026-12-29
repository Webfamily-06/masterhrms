-- =============================================================================
-- MasterHRMS Target 1 Production Migration — Batch 1 (P1)
-- Scope: FIX-031 — Durable cron execution locks, run history linkage, and
--        ScheduledReport + ScheduledReportRun persistence.
-- Target: Production Supabase PostgreSQL (additive & idempotent only)
-- Safety: ZERO DROP / TRUNCATE / DELETE / destructive ALTER operations.
-- Note: Preserves existing 13,093-row scheduled_job_runs table without DDL locks.
-- =============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- 1. Durable distributed cron execution locks (replaces process-local lock map)
CREATE TABLE IF NOT EXISTS "cron_execution_locks" (
  "id" VARCHAR(36) PRIMARY KEY,
  "job_key" VARCHAR(120) NOT NULL,
  "scope_key" VARCHAR(64) NOT NULL DEFAULT 'global',
  "tenant_id" VARCHAR(36),
  "run_id" VARCHAR(120) NOT NULL,
  "locked_by" VARCHAR(150) NOT NULL,
  "locked_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "heartbeat_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_cron_execution_locks_job_scope" UNIQUE ("job_key", "scope_key")
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cron_execution_locks_tenant_id_fkey') THEN
    ALTER TABLE "cron_execution_locks"
      ADD CONSTRAINT "cron_execution_locks_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_cron_execution_locks_expires_at"
  ON "cron_execution_locks" ("expires_at");

CREATE INDEX IF NOT EXISTS "idx_cron_execution_locks_tenant_job"
  ON "cron_execution_locks" ("tenant_id", "job_key");

-- 2. Durable scheduled report subscriptions linked to report_definitions
CREATE TABLE IF NOT EXISTS "scheduled_reports" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "report_definition_id" VARCHAR(36),
  "name" VARCHAR(180) NOT NULL,
  "report_type" VARCHAR(80) NOT NULL DEFAULT 'custom',
  "export_format" VARCHAR(16) NOT NULL DEFAULT 'csv',
  "schedule_cron" VARCHAR(60) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  "recipients_json" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "filters_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_run_at" TIMESTAMPTZ,
  "next_run_at" TIMESTAMPTZ,
  "last_status" VARCHAR(30),
  "last_error" TEXT,
  "last_row_count" INTEGER,
  "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  "created_by" VARCHAR(36),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_scheduled_reports_format"
    CHECK ("export_format" IN ('csv', 'pdf', 'xlsx'))
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scheduled_reports_tenant_id_fkey') THEN
    ALTER TABLE "scheduled_reports"
      ADD CONSTRAINT "scheduled_reports_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scheduled_reports_report_definition_id_fkey') THEN
    ALTER TABLE "scheduled_reports"
      ADD CONSTRAINT "scheduled_reports_report_definition_id_fkey"
      FOREIGN KEY ("report_definition_id") REFERENCES "report_definitions"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_scheduled_reports_tenant_active"
  ON "scheduled_reports" ("tenant_id", "is_active");

CREATE INDEX IF NOT EXISTS "idx_scheduled_reports_due"
  ON "scheduled_reports" ("is_active", "next_run_at");

CREATE INDEX IF NOT EXISTS "idx_scheduled_reports_tenant_def"
  ON "scheduled_reports" ("tenant_id", "report_definition_id");

-- 3. Durable scheduled report execution history & idempotency guard
CREATE TABLE IF NOT EXISTS "scheduled_report_runs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL,
  "scheduled_report_id" VARCHAR(36) NOT NULL,
  "job_run_id" TEXT,
  "idempotency_key" VARCHAR(180) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'running',
  "recipient_count" INTEGER NOT NULL DEFAULT 0,
  "row_count" INTEGER NOT NULL DEFAULT 0,
  "duration_ms" INTEGER,
  "error_message" TEXT,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "finished_at" TIMESTAMPTZ,
  CONSTRAINT "uq_scheduled_report_runs_tenant_idem" UNIQUE ("tenant_id", "idempotency_key"),
  CONSTRAINT "chk_scheduled_report_runs_status"
    CHECK ("status" IN ('running', 'succeeded', 'failed', 'skipped'))
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scheduled_report_runs_tenant_id_fkey') THEN
    ALTER TABLE "scheduled_report_runs"
      ADD CONSTRAINT "scheduled_report_runs_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scheduled_report_runs_scheduled_report_id_fkey') THEN
    ALTER TABLE "scheduled_report_runs"
      ADD CONSTRAINT "scheduled_report_runs_scheduled_report_id_fkey"
      FOREIGN KEY ("scheduled_report_id") REFERENCES "scheduled_reports"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scheduled_report_runs_job_run_id_fkey') THEN
    ALTER TABLE "scheduled_report_runs"
      ADD CONSTRAINT "scheduled_report_runs_job_run_id_fkey"
      FOREIGN KEY ("job_run_id") REFERENCES "scheduled_job_runs"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_scheduled_report_runs_tenant_report"
  ON "scheduled_report_runs" ("tenant_id", "scheduled_report_id", "started_at");

RESET statement_timeout;
RESET lock_timeout;
