-- STAGED MIGRATION (DO NOT AUTO-RUN ON PRODUCTION WITHOUT BACKUP & AUDIT REVIEW)
-- FIX-012 (GAP-010 / P3-03): Add canonical ctc_annual column on employees and keep employees.salary strictly monthly.

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS ctc_annual NUMERIC(14, 2);

COMMENT ON COLUMN employees.salary IS 'Canonical MONTHLY gross base salary (INR). Do NOT store annual CTC here.';
COMMENT ON COLUMN employees.ctc_annual IS 'Canonical ANNUAL CTC (INR). Equal to employee_salary_assignments.ctc_annual when present.';

-- STEP 1 (READ-ONLY AUDIT): Inspect employees where salary disagrees with active salary assignment by ~12x.
-- Run this SELECT first and review manually before running any UPDATE:
-- SELECT
--   e.id,
--   e.employee_code,
--   e.salary AS stored_salary,
--   a.ctc_monthly,
--   a.ctc_annual,
--   CASE
--     WHEN a.ctc_annual IS NOT NULL AND ABS(e.salary - a.ctc_annual) < 1 THEN 'LIKELY_ANNUAL_IN_SALARY_COL'
--     WHEN a.ctc_monthly IS NOT NULL AND ABS(e.salary - a.ctc_monthly) < 1 THEN 'CORRECT_MONTHLY'
--     ELSE 'MANUAL_REVIEW'
--   END AS unit_check
-- FROM employees e
-- LEFT JOIN employee_salary_assignments a
--   ON a.employee_id = e.id AND a.is_current = true
-- WHERE e.salary IS NOT NULL AND e.salary > 0;

-- STEP 2 (SAFE BACKFILL — run only AFTER verifying Step 1):
-- Populate ctc_annual from active assignment where available; otherwise derive salary * 12 for confirmed-monthly rows.
UPDATE employees e
SET ctc_annual = a.ctc_annual
FROM employee_salary_assignments a
WHERE a.employee_id = e.id
  AND a.is_current = true
  AND a.ctc_annual IS NOT NULL
  AND e.ctc_annual IS NULL;
