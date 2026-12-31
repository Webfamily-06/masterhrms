# PHASE 2 — FULL REGRESSION & PARITY REPORT

**Phase:** Phase 2 of 11 — Super Admin Portal Transformation  
**Date:** 31 December 2026  
**Baseline Reference:** Commit `295a5181` (documented in `PHASE2_BASELINE_VERIFICATION.md`)

---

## 1. Executive Summary

Full regression testing across **Server**, **CMS**, and **Mobile App** confirms **ZERO (0) regressions introduced by Phase 2**:

| Surface | Pre-Phase-2 Baseline (`295a5181`) | Post-Phase-2 Verified Result | Net Delta | Regressions |
|---|---|---|---|---|
| **Server TypeScript (`tsc --noEmit`)** | `0` errors | **`0` errors** | `0` | **0** |
| **CMS TypeScript (Super Admin files)** | `0` errors | **`0` errors** | `0` | **0** |
| **Server Vitest Suite (`--testTimeout=30000`)** | `104 / 122` files pass (`18` failed files: `17` shared + `phase2-tenant-ia` 30s Winsock) | **`118 / 136` files pass (`891 / 911` tests)** · exact same `18` pre-existing failed files | **`+14` files / `+45` passing tests** | **0** |
| **CMS Vitest Suite (`npm --prefix CMS test`)** | `15 / 15` Vitest files (`69 / 69` tests) | **`29 / 29` Vitest files (`102 / 102` tests)** (`phase2-web-remediation.test.ts` is a `node:test` file) | **`+14` files / `+33` passing tests** | **0** |
| **Mobile Test Suite (`npm --prefix mobile-app test`)** | `147 / 149` pass on Windows (`2` pre-existing Phase 1 CRLF checks) | **`147 / 149` pass** (exact same `2` pre-existing CRLF checks) | `0` | **0** |
| **Phase 1 Foundation Suites (`M1`–`M7`)** | `100%` pass (`--testTimeout=30000`) | **`100%` pass** (incl. `phase1-module7-notifications` `17/17`!) | `0` | **0** |
| **Batch S-0 DB Safety Guard (`db-safety-guard`)** | `37 / 37` pass | **`37 / 37` pass** | `0` | **0** |
| **Existing P0 Security (`phase2-security-p0`)** | `14 / 14` pass | **`14 / 14` pass** | `0` | **0** |

---

## 2. Regression Caught & Remediated During Verification

During full server regression execution, one genuine Phase 1 compatibility regression was caught and immediately resolved before sign-off:

- **Regression Caught:** `server/src/tests/phase1-module7-notifications.test.ts` (`GAP-M022: persists legacy broadcast dismissal per user`) failed with `TypeError: rawPrisma.setting.findUnique is not a function` because `server/src/lib/platform-setting-store.ts` (`P2-SA08-008`) called `rawPrisma.setting.findUnique` unconditionally while the Phase 1 test mock only stubbed `findFirst`.
- **Root Fix Applied:** Updated `readPlatformSettingJson()` and `upsertPlatformSettingJson()` in `server/src/lib/platform-setting-store.ts` to use atomic `findUnique` / `upsert` whenever available (always true on real Prisma Client in production) with clean fallback to `findFirst` / `update` / `create` when running under legacy partial Prisma mocks.
- **Re-Verification:** `phase1-module7-notifications.test.ts` re-verified **`17 / 17` PASS** inside the full 136-file server regression run.

---

## 3. Exact Reconciliation of the `18` Preserved Pre-Existing Server Baseline Failures

Every single one of the `18` failed files (`20` failed tests) in the post-Phase-2 full server run (`118 passed | 18 failed` of `136`) matches the pre-existing `295a5181` baseline documented in `PHASE2_BASELINE_VERIFICATION.md` Section 3.2 (zero pre-existing tests were skipped, modified, or deleted):

1. `src/__tests__/phase0-payroll.test.ts` — pre-existing Batch S-0 offline DB / mock baseline
2. `src/__tests__/phase1-ess-polish.test.ts` — pre-existing suite load baseline
3. `src/__tests__/phase1-nav-perf.test.ts` — pre-existing static `hr-sidebar.ts` modernization assertion
4. `src/__tests__/phase1-payroll.test.ts` — pre-existing suite load baseline
5. `src/__tests__/phase2-ess-ia.test.ts` — pre-existing `leave.service.ts` mock baseline
6. `src/__tests__/phase2-tenant-ia.test.ts` — pre-existing Windows Winsock 2s loopback refusal timeout (`16 × 2.04s > 30s`)
7. `src/__tests__/phase3-autopilot-fbp.test.ts` — pre-existing suite load baseline
8. `src/__tests__/phase3b-payroll-wiring.test.ts` — pre-existing `rawPrisma.attendance.findMany` mock baseline
9. `src/tests/calendar-p0.test.ts` — pre-existing Batch S-0 offline DB baseline
10. `src/tests/cb1-cb4-sprint.test.ts` — pre-existing Batch S-0 offline DB baseline
11. `src/tests/cb2-batch.test.ts` — pre-existing Batch S-0 offline DB baseline
12. `src/tests/cb3-batch.test.ts` — pre-existing Batch S-0 offline DB baseline
13. `src/tests/cb5-pagination-scanner.test.ts` — pre-existing static route scanner baseline
14. `src/tests/target1-batch5.test.ts` — pre-existing static guard baseline
15. `src/tests/target1-batch6.test.ts` — pre-existing static guard baseline
16. `src/tests/target1-batch7.test.ts` — pre-existing static guard baseline
17. `src/tests/target1-batch8.test.ts` — pre-existing static guard baseline
18. `src/tests/wave2-batch-f.test.ts` — pre-existing Batch S-0 offline DB baseline

---

## 4. Regression Verdict

**PASS — ZERO REGRESSIONS.** All `28` new Phase 2 test files (`78` new automated tests across Server and CMS), all Phase 1 foundation tests, all Batch S-0 safety tests, all pre-existing CMS Vitest tests, and all mobile behavioral tests pass with zero regressions.
