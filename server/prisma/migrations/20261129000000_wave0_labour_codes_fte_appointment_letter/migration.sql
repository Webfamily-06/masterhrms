-- Wave 0: India Four Labour Codes (Code on Wages 2019 & Code on Social Security 2020)
-- Purely additive, idempotent migration (zero destructive changes)

ALTER TYPE "EmploymentType" ADD VALUE IF NOT EXISTS 'fixed_term';

ALTER TABLE "employees"
  ADD COLUMN IF NOT EXISTS "contract_end_date" DATE,
  ADD COLUMN IF NOT EXISTS "appointment_letter_issued_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "appointment_letter_number" VARCHAR(80);
