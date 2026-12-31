# Phase 5 — Regression Test Report

Exact fresh post-fix command outcomes recorded on 2026-12-31:

| Check / Suite | Command / Scope | Result | Notes |
|---|---|---|---|
| Server `tsc --noEmit` | `Push-Location server; npx tsc --noEmit` | **PASS (exit 0)** | 0 errors |
| Mobile `tsc --noEmit` | `Push-Location mobile-app; npx tsc --noEmit` | **PASS (exit 0)** | 0 errors |
| CMS `tsc --noEmit` | `Push-Location CMS; npx tsc --noEmit` | **3 pre-existing** | 0 errors in Phase 5 / production files; 3 untouched mock errors in `src/tests/phase2-sa01-dashboard-shell.test.ts` |
| Prisma Schema Validation | `Push-Location server; npx prisma validate` | **PASS (exit 0)** | Read-only validation |
| Phase 5 Server DEP Readiness | `server/src/tests/phase5-dep-readiness.test.ts` | **11/11 passed** | DEP-001 (PG 17.11 restore facts + 4 actions + archive/verify/symlink), DEP-002 (AuditLog proxy guard + 0 destructive DDL), DEP-003 (Upstash runbook + cache + PII), DEP-004 (`getPushConfigDiagnostics`), DEP-005 (SAML/eSign fail-closed + runbooks) |
| Phase 5 Server Security & API | `server/src/tests/phase5-manager-portal-security-api.test.ts` | **12/12 passed** | All P0/P1 manager scoping, masking, CSV & RBAC guards |
| Expense Two-Tier Regression | `server/src/tests/core-finance-crm-helpdesk.test.ts` | **7/7 passed** | Passed after reordering `FINANCE_ROLE_REQUIRED` before scope check + adding `managerId` in mock |
| CB-5 Pagination Scanner | `server/src/tests/cb5-pagination-scanner.test.ts` | **4/5 passed** | 1 pre-existing failure listing 6 untouched files; **0 Phase 5 files flagged** |
| **Fresh Full Server Vitest Regression** | `Push-Location server; npx vitest run --testTimeout=30000` | **133/148 files, 1,135/1,157 tests passed (`0` skipped)** | 15 pre-existing baseline failures (22 tests), **0 new Phase 5 regressions** |
| Full CMS Vitest Suite | `npm --prefix CMS test` | **38/39 suites, 206/206 tests passed (`0` skipped)** | Includes `phase5-manager-portal-ui.test.ts` **5/5**; only pre-existing `phase2-web-remediation.test.ts` (node:test file) failed collection |
| Full Mobile Test Suite | `npm --prefix mobile-app test` | **180/182 passed (`0` skipped)** | Includes `phase5-manager-portal-mobile.test.mjs` **5/5**; same 2 pre-existing Phase 1 checks as Phase 4 |
| Phase 5 Playwright E2E | `tests/e2e/phase5-manager-portal.spec.ts` | **8/8 passed (12.0s)** | Both `chromium` and `mobile-iphone-se` |
| Phase 4 Playwright E2E | `tests/e2e/phase4-hr-core.spec.ts` | **7/7 passed (51.0s)** | Zero Phase 4 regression |
| Governance Check | `git status --short server/prisma/schema.prisma .env server/.env CMS/.env mobile-app/.env` | **PASS (`GOV_CLEAN=TRUE`)** | Empty output |

## Separated Section 10 Totals

1. **Phase 5 Owned Findings:** **20/20** `COMPLETED` & `VERIFIED` (`6` P0, `14` P1, `0` P2, `0` P3)
2. **Carried-Forward Dependency Gates:** **5/5** `OPEN` (`DEP-001`–`DEP-005` — all `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL` with external/DBA gates open)
3. **Existing Baseline Failures:** Server `15` test files (`22` tests) · CMS `1` collection error (`phase2-web-remediation.test.ts`) · Mobile `2` Phase 1 checks · CMS `tsc` `3` mock errors (`phase2-sa01-dashboard-shell.test.ts`)
4. **Newly Introduced Regressions:** **0**

## Pre-Existing Failing Server Test Files (15, Fresh Post-Fix Run)

- `src/__tests__/phase0-payroll.test.ts`
- `src/__tests__/phase1-nav-perf.test.ts`
- `src/__tests__/phase2-tenant-ia.test.ts`
- `src/__tests__/phase3b-payroll-wiring.test.ts`
- `src/tests/calendar-p0.test.ts`
- `src/tests/cb1-cb4-sprint.test.ts`
- `src/tests/cb2-batch.test.ts`
- `src/tests/cb3-batch.test.ts`
- `src/tests/cb5-pagination-scanner.test.ts` (6 untouched files flagged; 0 Phase 5 files)
- `src/tests/phase3-security-hardening.test.ts`
- `src/tests/target1-batch5.test.ts`
- `src/tests/target1-batch6.test.ts`
- `src/tests/target1-batch7.test.ts` (CWD path quirk: `server/CMS/...`)
- `src/tests/target1-batch8.test.ts` (CWD path quirk: `server/server/...`)
- `src/tests/wave2-batch-f.test.ts` (offline DB `127.0.0.1:1`)
