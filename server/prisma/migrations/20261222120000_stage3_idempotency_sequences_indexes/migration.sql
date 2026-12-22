-- Stage 3 Expand-and-Contract Non-Destructive Migration (CHK-06.02, CHK-06.07, CHK-07.01, CHK-09.04)
-- Strictly additive: ZERO DROP TABLE, ZERO DROP COLUMN, ZERO RENAME COLUMN.

-- 1. Multi-instance PostgreSQL Idempotency Keys table (CHK-07.01, CHK-07.04)
CREATE TABLE IF NOT EXISTS "idempotency_keys" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "user_id" VARCHAR(64) NOT NULL,
  "route" VARCHAR(160) NOT NULL,
  "key" VARCHAR(160) NOT NULL,
  "payload_hash" VARCHAR(64) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PROCESSING',
  "status_code" INTEGER,
  "response_body" JSONB,
  "locked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "idempotency_keys_tenant_id_user_id_route_key_key"
  ON "idempotency_keys" ("tenant_id", "user_id", "route", "key");
CREATE INDEX IF NOT EXISTS "idempotency_keys_expires_at_idx"
  ON "idempotency_keys" ("expires_at");
CREATE INDEX IF NOT EXISTS "idempotency_keys_status_locked_at_idx"
  ON "idempotency_keys" ("status", "locked_at");
CREATE INDEX IF NOT EXISTS "idempotency_keys_tenant_id_idx"
  ON "idempotency_keys" ("tenant_id");

-- 2. Atomic Per-Tenant Sequence Counters for Invoice/Order Numbering (CHK-06.07)
CREATE TABLE IF NOT EXISTS "tenant_sequences" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "seq_key" VARCHAR(80) NOT NULL,
  "last_value" BIGINT NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_sequences_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_sequences_tenant_id_seq_key_key"
  ON "tenant_sequences" ("tenant_id", "seq_key");
CREATE INDEX IF NOT EXISTS "tenant_sequences_tenant_id_idx"
  ON "tenant_sequences" ("tenant_id");

-- 3. Missing Tenant-Scoped Table Indexes (CHK-09.04)
CREATE INDEX IF NOT EXISTS "departments_tenant_id_idx" ON "departments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "asset_activity_logs_tenant_id_idx" ON "asset_activity_logs" ("tenant_id");
CREATE INDEX IF NOT EXISTS "product_categories_tenant_id_idx" ON "product_categories" ("tenant_id");
CREATE INDEX IF NOT EXISTS "brands_tenant_id_idx" ON "brands" ("tenant_id");
CREATE INDEX IF NOT EXISTS "warehouses_tenant_id_idx" ON "warehouses" ("tenant_id");
CREATE INDEX IF NOT EXISTS "stock_adjustments_tenant_id_idx" ON "stock_adjustments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "cash_registers_tenant_id_idx" ON "cash_registers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "register_shifts_tenant_id_idx" ON "register_shifts" ("tenant_id");

-- 4. Duplicate Prevention Indexes for Payroll & Billing Invoices (CHK-06.02, CHK-06.07)
CREATE UNIQUE INDEX IF NOT EXISTS "uq_payroll_runs_tenant_period_regular"
  ON "payroll_runs" ("tenant_id", "period_year", "period_month", "run_type")
  WHERE "status" NOT IN ('cancelled', 'voided');

CREATE UNIQUE INDEX IF NOT EXISTS "uq_billing_invoices_tenant_invoice_no"
  ON "billing_invoices" ("tenant_id", "invoice_no");
