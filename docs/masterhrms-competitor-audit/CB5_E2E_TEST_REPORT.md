# CB-5 Playwright E2E Test Report (FIX-073)

**Date:** 2026-12-29
**Playwright Version:** `1.64.1` (Chromium headless `chrome-win64`)
**Command Executed:** `E2E_BASE_URL=http://localhost:3000 npx playwright test --project=chromium`

## 1. Suite Expansion Before vs After
- **Before CB-5:** `1` spec (`tests/e2e/production-smoke.spec.ts`, 5 public-route checks; broken `@playwright/test` import prevented CLI launch).
- **After CB-5:** `6` specs (`17` tests per browser project across 5 configured projects = `85` matrix entries), plus reusable isolated fixture layer `tests/e2e/helpers/test-fixtures.ts`.

## 2. Core Business Journey Execution Matrix (Live Chromium)
| Spec File | Journey | Execution Mode | Tests | Passed | Failed | Key Assertions Verified |
|---|---|---|---:|---:|---:|---|
| `journey-1-employee-onboarding.spec.ts` | Journey 1 — Employee Onboarding | `local-mock` | 3 | **3** | 0 | Feature-gated `/register` disabled card (FIX-041), required-field 400, onboarding creation `pending`, Employee RBAC 403 |
| `journey-2-employee-create-edit.spec.ts` | Journey 2 — Employee Create & Edit | `local-mock` | 3 | **3** | 0 | Required-field 400, `confirmBankAccount` mismatch 400, create + edit flow, cross-tenant `tenant-cb5-e2e-beta` isolation (404), Employee RBAC 403 |
| `journey-3-attendance-leave.spec.ts` | Journey 3 — Attendance & Leave | `local-mock` | 2 | **2** | 0 | `/me/attendance` load, regularization reason validation (400), leave apply (`pending`), mandatory rejection reason (400), HR approval transition |
| `journey-4-payroll-run.spec.ts` | Journey 4 — Payroll Run | `local-mock` | 2 | **2** | 0 | Period validation (400), isolated calculation preview (Gross/Net), run approval, **fail-closed 503** on Direct Bank Payout (zero real transfers), Employee RBAC 403 |
| `journey-5-exit-alumni.spec.ts` | Journey 5 — Exit & Alumni | `local-mock` | 2 | **2** | 0 | Resignation submit & HR approval transition, F&F settlement preview, Employee blocked from other employees' F&F (403) & alumni directory (403) |
| **CB-5 New Journeys Subtotal** | **5 Core Journeys** | **`local-mock`** | **12** | **12** | **0** | **100% PASS in live headless Chromium** |
| `production-smoke.spec.ts` *(Pre-existing)* | Public Smoke, Responsive, 404, SEO, Offline | live CMS | 5 | 4 | 1 | Pre-existing `OfflineBanner` test on `/login` (not weakened) |
| **Combined Chromium Total** | **6 Specs** | **Local** | **17** | **16** | **1** | **0 skipped** |

## 3. Local vs Staging Separation
- Default mode (`E2E_STAGING_URL` unset) runs in deterministic `local-mock` mode with isolated test tenants (`tenant-cb5-e2e-alpha` / `tenant-cb5-e2e-beta`) and zero database mutations.
- Full database-backed staging verification requires setting `E2E_STAGING_URL` and isolated test-only credentials (never production).
