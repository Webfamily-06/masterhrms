# CB-5 Zod Schema Regression Report (FIX-046)

**Date:** 2026-12-29

## Verified Schema & Resolver Matrix
| Schema / Middleware | Suite | Cases Verified | Result |
|---|---|---|---|
| `createEmployeeSchema` & `updateEmployeeSchema` | `cb5-zod-alignment.test.ts`, `target1-batch7.test.ts` | Valid E.164 normalization, PAN/IFSC uppercasing, UIDAI Verhoeff Aadhaar checksum pass/fail, DOB >= 18 enforcement, `confirmBankAccount` mismatch rejection, legacy client omitting confirmBankAccount | **PASS** |
| `bulkEmployeeImportRowSchema` (`.strict()`) | `cb5-zod-alignment.test.ts`, `target1-batch7.test.ts` | Rejects mass-assignment unknown keys (`isSuperAdmin: true`), accepts valid CSV row | **PASS** |
| `createShiftSchema` & `updateShiftSchema` | `cb5-zod-alignment.test.ts` | Overnight shift (22:00→06:00 = 480m), code uppercasing, break >= duration rejection, time padding (`9:15` → `09:15`) | **PASS** |
| `ServerEnvSchema` & `validateServerEnv` | `cb5-zod-alignment.test.ts` | Rejects invalid prod `DATABASE_URL`, short `JWT_SECRET`, `EXTERNAL_PROVIDERS_MOCK=true` | **PASS** |
| `validateBody` / `validateParams` / `validateQuery` | `cb5-zod-alignment.test.ts` | Returns structured 400 `VALIDATION_FAILED` with `details[]`; coerces valid params/query | **PASS** |
| `@hookform/resolvers/zod` `zodResolver` | `cb5-zod-alignment.test.ts`, `cb5-*-forms.test.tsx` | Live async validation on Login, Employee, Leave, Shift, Attendance, Payroll, Asset & Expense forms under `zod@3.25.76` | **PASS** |
| All 4 CMS search schemas | `cb5-zod-alignment.test.ts` | `managerHubSearchSchema`, `paymentFailed`, `paymentPending`, `paymentSuccess` parse & `.catch()` cleanly | **PASS** |
