-- STAGED MIGRATION (DO NOT AUTO-RUN ON PRODUCTION WITHOUT BACKUP & KEY PROVISIONING)
-- FIX-017 (GAP-002 / P3-02): Additive AES-256-GCM envelope encryption + HMAC-SHA256 blind-index columns.
-- Zero-downtime strategy:
--   Phase 1: Add *_enc and *_bidx columns (this migration).
--   Phase 2: Deploy dual-write / dual-read application code using server/src/lib/pii-encryption.ts.
--   Phase 3: Run backfill script with PII_ENCRYPTION_KEY & PII_BLIND_INDEX_KEY set via secret manager.
--   Phase 4: Verify 100% row parity, then scrub plaintext columns in a separately approved migration.

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS pan_enc TEXT,
  ADD COLUMN IF NOT EXISTS pan_bidx CHAR(64),
  ADD COLUMN IF NOT EXISTS aadhaar_enc TEXT,
  ADD COLUMN IF NOT EXISTS aadhaar_bidx CHAR(64),
  ADD COLUMN IF NOT EXISTS uan_enc TEXT,
  ADD COLUMN IF NOT EXISTS uan_bidx CHAR(64),
  ADD COLUMN IF NOT EXISTS esi_number_enc TEXT,
  ADD COLUMN IF NOT EXISTS esi_number_bidx CHAR(64),
  ADD COLUMN IF NOT EXISTS pf_number_enc TEXT,
  ADD COLUMN IF NOT EXISTS pf_number_bidx CHAR(64),
  ADD COLUMN IF NOT EXISTS bank_account_enc TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_bidx CHAR(64),
  ADD COLUMN IF NOT EXISTS bank_ifsc_enc TEXT;

CREATE INDEX IF NOT EXISTS idx_employees_tenant_pan_bidx ON employees (tenant_id, pan_bidx) WHERE pan_bidx IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_employees_tenant_aadhaar_bidx ON employees (tenant_id, aadhaar_bidx) WHERE aadhaar_bidx IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_employees_tenant_uan_bidx ON employees (tenant_id, uan_bidx) WHERE uan_bidx IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_employees_tenant_bank_bidx ON employees (tenant_id, bank_account_bidx) WHERE bank_account_bidx IS NOT NULL;
