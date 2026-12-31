-- ============================================================================
-- STAGED REFERENCE MIGRATION ONLY — DO NOT EXECUTE WITHOUT DBA APPROVAL
-- Gate: DEP-002 / P1-AUDIT-005 (Database-Layer AuditLog Immutability Trigger)
-- Table: public.audit_logs (mapped from Prisma model AuditLog)
-- Safety: Additive trigger only. No DROP TABLE, no DROP COLUMN, no TRUNCATE.
-- ============================================================================

-- 1. Trigger function blocking UPDATE and DELETE on public.audit_logs
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: % is forbidden on public.audit_logs (append-only)', TG_OP
    USING ERRCODE = '42501';
END;
$$;

-- 2. Attach idempotent BEFORE UPDATE OR DELETE trigger
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_audit_logs_immutable'
      AND tgrelid = 'public.audit_logs'::regclass
  ) THEN
    CREATE TRIGGER trg_audit_logs_immutable
      BEFORE UPDATE OR DELETE ON public.audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_audit_log_mutation();
  END IF;
END;
$$;

-- 3. Optional FK Integrity Hardening Proposal (review before applying):
--    Verify zero orphan tenant_id rows before enforcing any new constraint:
--    SELECT COUNT(*) FROM public.audit_logs a
--      LEFT JOIN public.tenants t ON t.id = a.tenant_id
--      WHERE a.tenant_id IS NOT NULL AND t.id IS NULL;
--
--    If count = 0 and existing schema lacks the FK, add it NOT VALID first:
--    ALTER TABLE public.audit_logs
--      ADD CONSTRAINT fk_audit_logs_tenant_id
--      FOREIGN KEY (tenant_id) REFERENCES public.tenants(id)
--      ON DELETE CASCADE NOT VALID;
--    ALTER TABLE public.audit_logs VALIDATE CONSTRAINT fk_audit_logs_tenant_id;

-- 4. Verification Queries (run after DBA applies trigger in staging first):
--    SELECT tgname, tgenabled FROM pg_trigger
--      WHERE tgrelid = 'public.audit_logs'::regclass AND tgname = 'trg_audit_logs_immutable';
--    -- Expect UPDATE/DELETE to raise ERRCODE 42501 / AUDIT_LOG_IMMUTABLE
--    -- Expect INSERT to succeed normally

-- 5. Rollback SQL (manual maintenance window only):
--    DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
--    DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();
