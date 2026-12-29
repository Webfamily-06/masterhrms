-- ============================================================================
-- DO NOT EXECUTE AUTOMATICALLY — FINAL PHASE 4 DESTRUCTIVE CLEANUP TEMPLATE
-- FIX-017 (GAP-002 / P3-02): Drop plaintext statutory & banking columns
-- ============================================================================
-- PRE-DROP CHECKLIST (ALL MUST BE TRUE & SIGNED OFF BEFORE UNCOMMENTING):
--   1. Full point-in-time Supabase backup captured and restore-tested in staging.
--   2. Dual-write application code (employee.service.ts + all write routes) deployed to production.
--   3. PII_ENCRYPTION_KEY rotated away from any chat-shared key and stored in hosting secret manager.
--   4. PII_BLIND_INDEX_KEY configured separately from PII_ENCRYPTION_KEY in hosting secret manager.
--   5. backfill-pii-encryption.ts --rotate --apply executed and DRY_RUN reports pending=0.
--   6. All statutory exports (ECR/ESIC/Form 16/Form 24Q) & UI reads verified decrypting *_enc columns.
--   7. Parity query confirms ZERO rows where plain column IS NOT NULL and *_enc IS NULL.
--
-- ROLLBACK STRATEGY:
--   Restore from pre-drop backup snapshot OR re-add plaintext columns and decrypt from *_enc using
--   active PII_ENCRYPTION_KEY + PII_KEY_RING.
-- ============================================================================

/*
ALTER TABLE employees
  DROP COLUMN IF EXISTS pan,
  DROP COLUMN IF EXISTS aadhaar,
  DROP COLUMN IF EXISTS uan,
  DROP COLUMN IF EXISTS esi_number,
  DROP COLUMN IF EXISTS pf_number,
  DROP COLUMN IF EXISTS bank_account,
  DROP COLUMN IF EXISTS bank_ifsc;
*/

