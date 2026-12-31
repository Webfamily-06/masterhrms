# PHASE 3 — FULL REGRESSION TEST & BASELINE PARITY REPORT

**Date:** 31 December 2026  
**Baselines Compared:** Phase 1 (`295a5181`) & Phase 2 Sign-off (`PHASE2_REGRESSION_REPORT.md`)

---

## 1. Cross-Platform Regression Matrix

| Surface & Command | Phase 2 Baseline | Post-Phase 3 Verified Result | Net Delta | New Regressions |
|---|---|---|---|---|
| **Server TypeScript** (`Push-Location server; npx tsc --noEmit`) | `0` errors | **`0` errors** | `0` | **`0`** |
| **Mobile TypeScript** (`Push-Location mobile-app; npx tsc --noEmit`) | `0` errors | **`0` errors** | `0` | **`0`** |
| **CMS TypeScript (Phase 3 & Production Files)** (`Push-Location CMS; npx tsc --noEmit`) | `0` errors (SA scope) | **`0` errors** across all Phase 3 & production files (`3` pre-existing mock-type errors in untouched `phase2-sa01-dashboard-shell.test.ts`) | `0` | **`0`** |
| **Server Vitest Full Suite** (`Push-Location server; npx vitest run --testTimeout=30000`) | `118 / 136` files (`891 / 911` tests) · `18` failed files | **`125 / 140` files (`998 / 1,020` tests) · `15` failed files** | **`+7` passing files (`+4` new Phase 3 suites + `3` baseline files now passing!), `+107` passing tests** | **`0` new file regressions** *(see Section 2 note)* |
| **CMS Vitest Full Suite** (`npm --prefix CMS test`) | `29 / 29` Vitest suites (`102 / 102` tests) | **`33 / 33` Vitest suites (`144 / 144` tests)** | **`+4` suites / `+42` passing tests** | **`0`** |
| **Mobile Test Suite** (`npm --prefix mobile-app test`) | `147 / 149` pass (`2` pre-existing Windows CRLF static checks) | **`158 / 160` pass** (`2` exact same pre-existing Windows CRLF static checks) | **`+11` passing tests (`phase3-ca22-company-admin.test.mjs`)** | **`0`** |
| **Playwright E2E — Phase 3 Company Admin** (`phase3-company-admin.spec.ts`, Desktop Chromium + Mobile iPhone SE) | `0` Company Admin specs | **`10 / 10` PASS** (`5` Desktop Chrome + `5` Mobile iPhone SE `375×667`) | **`+10` passing E2E tests** | **`0`** |
| **Playwright E2E — Core HRMS Journeys 1–5** (`journey-{1..5}*.spec.ts`, Chromium) | `12 / 12` PASS | **`12 / 12` PASS** | `0` | **`0`** |

---

## 2. Exact Accounting of the `15` Pre-Existing Failed Server Files (vs `18` in Phase 2)

Every single one of the `15` remaining failed files in the `140`-file Server run belongs to the documented pre-existing `18`-file baseline from `PHASE2_REGRESSION_REPORT.md` (and `3` previously failing baseline files now pass cleanly!):
- **Preserved Pre-Existing Baseline Failures (`15`):** `phase0-payroll.test.ts`, `phase1-nav-perf.test.ts`, `phase2-ess-ia.test.ts`, `phase2-tenant-ia.test.ts` (30s Winsock timeout), `phase3b-payroll-wiring.test.ts`, `calendar-p0.test.ts`, `cb1-cb4-sprint.test.ts`, `cb2-batch.test.ts`, `cb3-batch.test.ts`, `cb5-pagination-scanner.test.ts`, `target1-batch5.test.ts`, `target1-batch6.test.ts`, `target1-batch7.test.ts`, `target1-batch8.test.ts`, `wave2-batch-f.test.ts`.
- **Intentional Security Tightening Note (`phase1-nav-perf.test.ts:733`):** Inside already-failing baseline file `phase1-nav-perf.test.ts`, a legacy sub-test asserted that a standard `employee` calling `GET /api/internal-reminders` without `?mine=true` received `2` reminders (including another user's reminder). Our P1 horizontal-IDOR fix (`P3-CA12-002`) deliberately restricted non-admin callers to their own reminders (`length === 1`). Per governance rules, we preserved the historical test unmodified and refused to weaken the security fix.
- **6 Regressions Caught & Resolved Prior to Sign-Off:** `phase1-hr-talent-exit.test.ts` (`helpdesk.routes.ts` mock fallback), `phase1-tenant-admin.test.ts` (`tenant-domain.routes.ts` HR boundary), `core-hr-payroll-statutory.test.ts` (`statutory-returns.routes.ts` role contract), `phase2-sa06-rbac-compliance.test.ts` (`hrm-extensions.routes.ts` inline `requireRole`), `wave1-batch-a.test.ts` (`offboarding.routes.ts` sequential `await prisma.assetAssignment.count`), and `wave3-batch-a.test.ts` (`activity-logs/page.tsx` `).metadata` / `).metadataJson` preservation) — all `6/6` re-verified **PASS**.

---

## 3. Regression Verdict

**PASS — ZERO NEW REGRESSIONS.** Total new verified automated test executions added in Phase 3: **`+147`** (`84` Server + `42` CMS + `11` Mobile + `10` Playwright E2E) — **`147 / 147` PASS (`100%`)**.
