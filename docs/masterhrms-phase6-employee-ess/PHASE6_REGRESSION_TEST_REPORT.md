# Phase 6 — Regression Test Report

**Date:** 2026-12-31

## 1. TypeScript Typechecks
| Package | Command | Result | Notes |
|---|---|---|---|
| `server` | `Push-Location server; npx tsc --noEmit` | **Exit 0** | 0 errors |
| `CMS` | `Push-Location CMS; npx tsc --noEmit` | **0 production / Phase 6 errors** | Exit 2 solely from 3 pre-existing mock errors in untouched `src/tests/phase2-sa01-dashboard-shell.test.ts` |
| `mobile-app` | `Push-Location mobile-app; npx tsc --noEmit` | **Exit 0** | 0 errors |

## 2. New Phase 6 Automated Test Suites (+22 Tests, 8 E2E Runs)
- **Server (`server/src/tests/phase6-employee-ess-api.test.ts`):** **17/17 passed** (11 static contract + 6 live Express runtime HTTP security/validation tests).
- **CMS (`CMS/src/tests/phase6-employee-ess-ui.test.ts`):** **3/3 passed**.
- **Mobile (`mobile-app/tests/phase6-employee-ess-mobile.test.mjs`):** **2/2 passed**.
- **Playwright E2E (`tests/e2e/phase6-employee-ess.spec.ts`):** **8/8 passed** (`chromium` + `mobile-iphone-se`).

## 3. Targeted Prior-Phase & Regression Runs
- `src/__tests__/phase0-hr-flows.test.ts`: **17/17 passed** (compatibility fallback added in `GET /payslips/:id` for mock `db.payslip.findUnique`).
- `src/tests/phase5-manager-portal-security-api.test.ts`: **12/12 passed**.
- `src/tests/phase5-dep-readiness.test.ts`: **11/11 passed**.
- Playwright `phase4-hr-core.spec.ts` + `phase5-manager-portal.spec.ts`: **22/22 passed**.

## 4. Full Repository Regression Suites
| Suite | Result | Baseline Comparison | New Regressions |
|---|---|---|---|
| Server Vitest (`npx vitest run --testTimeout=30000`) | **134/149 files passed, 1,152/1,174 tests passed** (15 failed files, 22 failed tests) | Phase 5 baseline: 133/148 files, 1,135/1,157 tests (15 failed files, 22 failed tests) | **0** (+1 file, +17 tests passed) |
| CMS Vitest (`npm --prefix CMS test`) | **39/40 suites passed, 209/209 tests passed** | Phase 5 baseline: 38/39 suites, 206/206 tests | **0** (+1 suite, +3 tests passed) |
| Mobile Test (`npm --prefix mobile-app test`) | **182/184 tests passed** (2 pre-existing Phase 1 checks) | Phase 5 baseline: 180/182 tests | **0** (+2 tests passed) |
| Prisma Validate | **Exit 0** | Valid | **0** |

## 5. Pre-Existing Baseline Failures (Unchanged, Not Caused by Phase 6)
- **Server (15 files):** `phase0-payroll.test.ts`, `phase1-nav-perf.test.ts`, `phase2-tenant-ia.test.ts`, `phase3b-payroll-wiring.test.ts`, `calendar-p0.test.ts`, `cb1-cb4-sprint.test.ts`, `cb2-batch.test.ts`, `cb3-batch.test.ts`, `cb5-pagination-scanner.test.ts`, `phase3-security-hardening.test.ts`, `target1-batch5.test.ts`, `target1-batch6.test.ts`, `target1-batch7.test.ts`, `target1-batch8.test.ts`, `wave2-batch-f.test.ts`.
- **CMS (1 file):** `src/tests/phase2-web-remediation.test.ts` (node:test script failing Vitest collection).
- **Mobile (2 checks):** `phase1-module5-api-contracts.test.mjs:129`, `phase1-module7-notifications.test.mjs:126`.
