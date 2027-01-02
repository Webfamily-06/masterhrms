# Phase 10 — Final Regression Report

**Timestamp:** `2027-01-02T10:50:00+05:30`

| Command | Exit Code | Result |
|---|---:|---|
| `server: npx tsc --noEmit` | `0` | **0 errors** |
| `server: npx prisma validate` | `0` | **PASS** (`schema.prisma is valid`) |
| `CMS: npx tsc --noEmit` | `0` | **0 errors** (fixed 3 pre-existing errors via `P10-QA-002`) |
| `mobile-app: npx tsc --noEmit` | `0` | **0 errors** |
| `server: npx vitest run src/tests/phase10-* wave0-* phase7-* phase8-* --testTimeout=30000` | `0` | **4/4 files, 36/36 tests PASSED** |
| `server: npx vitest run --testTimeout=30000 --reporter=json` | `1` | **138/152 files, 1,178/1,199 tests PASSED** (14 pre-existing failing files / 21 tests; **+2 files / +9 tests vs P8 baseline**) |
| `npm --prefix CMS test` | `0` | **42/42 files, 222/222 tests PASSED** |
| `node --test CMS/src/tests/phase2-web-remediation.test.ts` | `1` | 6/8 passed (2 pre-existing stale assertions: `ROUTES.public` / `WorkspaceShell`) |
| `npm --prefix mobile-app test` | `0` | **196/196 tests PASSED** (0 failures) |
| `npx playwright test production-smoke phase5 phase6 phase7 phase10 --project=chromium` | `0` | **21/21 passed (Chromium, exit 0)** (24.5s) |

## Remaining 14 Pre-Existing Server Failing Files (Zero New Regressions)
1. `cb1-cb4-sprint.test.ts` (1 — `402` vs `403` entitlement mock)
2. `cb2-batch.test.ts` (3 — `402` vs `403` entitlement mock)
3. `cb3-batch.test.ts` (2 — `402` vs `403` entitlement mock)
4. `cb5-pagination-scanner.test.ts` (1 — cwd path check)
5. `phase3-security-hardening.test.ts` (1 — `403` expectation)
6. `target1-batch5.test.ts` (1 — `server/server/...` cwd path)
7. `target1-batch6.test.ts` (2 — `server/CMS/...` cwd path)
8. `target1-batch7.test.ts` (1 — `server/CMS/...` cwd path)
9. `target1-batch8.test.ts` (3 — cwd path check)
10. `wave2-batch-f.test.ts` (1 — DB unmocked init)
11. `__tests__/phase0-payroll.test.ts` (1 — `rawPrisma.attendance.findMany` mock)
12. `__tests__/phase1-nav-perf.test.ts` (2 — reminder/sidebar structural mock)
13. `__tests__/phase2-tenant-ia.test.ts` (1 — 30s timeout)
14. `__tests__/phase3b-payroll-wiring.test.ts` (1 — `rawPrisma.attendance.findMany` mock)
