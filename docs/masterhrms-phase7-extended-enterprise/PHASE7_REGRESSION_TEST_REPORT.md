# MasterHRMS Phase 7 — Regression Test Report

| Suite | Command | Result | Baseline Comparison |
|---|---|---|---|
| Server Typecheck | `server: npx tsc --noEmit` | **EXIT 0 (0 errors)** | Clean (baseline 0) |
| Mobile Typecheck | `mobile-app: npx tsc --noEmit` | **EXIT 0 (0 errors)** | Clean (baseline 0) |
| CMS Typecheck | `CMS: npx tsc --noEmit` | **0 errors in prod/P7 files** | 3 pre-existing errors in untouched `phase2-sa01-dashboard-shell.test.ts` |
| Prisma Validate | `server: npx prisma validate` | **PASS** | Valid schema |
| Server Phase 7 Suite | `npx vitest run src/tests/phase7-extended-enterprise.test.ts` | **12/12 PASSED** | New |
| CMS Phase 7 Suite | `npx vitest run src/tests/phase7-extended-enterprise.test.ts` | **7/7 PASSED** | New |
| Mobile Phase 7 Suite | `node --test tests/phase7-extended-enterprise.test.mjs` | **3/3 PASSED** | New |
| Playwright Phase 7 E2E | `npx playwright test tests/e2e/phase7-extended-enterprise.spec.ts --project=chromium --project=mobile-iphone-se` | **8/8 PASSED** | New |
| Playwright Phase 6 E2E | `npx playwright test tests/e2e/phase6-employee-ess.spec.ts --project=chromium` | **4/4 PASSED** | No regression |
| Full Server Vitest | `server: npx vitest run --testTimeout=30000` | **134/150 files (1,162/1,186 tests) passed** | Exposed 2 stale `findFirst` mocks (P3/P4); targeted re-run passed **2/2 files (64/64 tests)** |
| Full CMS Vitest | `npm --prefix CMS test` | **40/41 files (216/216 tests) passed** | 1 pre-existing empty suite `phase2-web-remediation.test.ts` |
| Full Mobile Tests | `npm --prefix mobile-app test` | **187/189 passed** | 2 pre-existing Phase 1 checks unchanged |
