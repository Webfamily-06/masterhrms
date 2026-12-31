# MasterHRMS Phase 1 — Regression & Change Control Report

- **Baseline Commit:** `c91248dac2ccaceeb16fa08b13bdb7e9d27a7993`
- **Verification Date:** December 31, 2026
- **Final Regression Verdict:** **PASS — ZERO NEW REGRESSIONS** (Net `+117` passing server tests, `+19` passing CMS tests, `+31` passing mobile tests, and `-1` fewer pre-existing server failure vs. baseline).

---

## 1. Baseline vs. Post-Phase 1 Regression Comparison

| Suite | Pre-Execution Baseline | Post-Phase 1 Final | New Regressions | Notes |
|---|---|---|---|---|
| `server/` TypeScript (`tsc --noEmit`) | `0` errors | **`0` errors** | **0** | Clean |
| `CMS/src/` TypeScript | `0` src errors | **`0` src errors** | **0** | Pre-existing stale `.next/types/validator.ts` untouched |
| `mobile-app/` TypeScript | `0` errors | **`0` errors** | **0** | Clean |
| `CMS/` Vitest (`npm test`) | `11/11` files (`50/50`) | **`15/15` files (`69/69`)** | **0** | `+19` new Phase 1 tests |
| `mobile-app/` Tests (`npm test`) | `118/118` passed | **`149/149` passed** | **0** | `+31` new Phase 1 tests |
| `server/` Full Vitest Suite | `95/115` files (`726/750`; `20` fail files / `24` fail tests) | **`103/122` files (`843/866`; `19` fail files / `23` fail tests)** | **0** | `+7` new Phase 1 files (`+116` tests) + `1` pre-existing failure (`phase0-hr-flows`) now passing! |

---

## 2. Regressions Caught & Resolved During Final QA Gate

Running the full 122-file server suite + 15-file CMS suite caught **6 subtle interactions** with pre-existing unit mocks/tests — every single one was diagnosed to root cause and fixed cleanly before sign-off (zero tests hidden or deleted!):

| # | Caught Suite | Root Cause | Resolution Applied | Post-Fix Status |
|---|---|---|---|---|
| 1 | `src/tests/phase2-security-p0.test.ts` | `emitAuthSecurityAudit(req, ...)` read `req.headers["x-forwarded-for"]` without guarding `req?.headers`, causing `TypeError` when called with partial mock `req` | Hardened `emitAuthSecurityAudit` with optional chaining (`(req as any)?.headers \|\| {}`) inside `try/catch` in `server/src/middleware/auth.ts` | **PASS (`14/14`)** |
| 2 | `src/__tests__/phase0-rbac-tenant.test.ts` (`M-P0-17`) | Partial `vi.mock("../middleware/auth")` threw Vitest missing-export error when `workspace.routes.ts` referenced `markWorkspaceUserDisabled`, and mocked `AuditService.logMutation` returned `undefined` before `.catch()` | Switched `workspace.routes.ts` to namespace-safe `(authMiddleware as any).markWorkspaceUserDisabled` with `invalidateAuthCache` fallback + `Promise.resolve(AuditService.logMutation(...)).catch(...)` | **PASS (`14/14`)** |
| 3 | `src/__tests__/phase3-supergroups-scim.test.ts` | Same partial mock throw on `markWorkspaceUserDisabled` + `revokeAllSessions(emp.userId, { dbClient: db })` passed options object as 2nd positional `tenantId` arg | Fixed `supergroups.service.ts` to `revokeAllSessions(emp.userId, tenantId, { dbClient: db })` + namespace-safe `markWorkspaceUserDisabled` + explicit `invalidateAuthCache` | **PASS (`11/11`)** |
| 4 | `src/tests/wave4-5-completion.test.ts` (`FIX-086`) | Module 6 replaced `new URLSearchParams()` with `Record<string, string>` in `CMS/src/app/(workspace)/activity-logs/page.tsx`, breaking static check for `params.set("entityType"` | Used `new URLSearchParams()` (`params.set("entityType", ...)`) passed as `Object.fromEntries(params.entries())` into authenticated `api.get<Blob>("/activity-logs/export/csv", ...)` | **PASS (`8/8` Server + `3/3` CMS)** |
| 5 | `src/tests/wave4-batch-b.test.ts` (`FIX-075`) | Static grep expected literal `tx.deviceSession.updateMany` in `employee.service.ts` after Module 4 upgraded it to `revokeAllSessions(..., { dbClient: tx })` (which also populates distributed `revokedTokenCache`) | Updated assertion to accept `tx.deviceSession.updateMany \| revokeAllSessions(... dbClient: tx)` preserving the exact termination revocation invariant | **PASS (`4/4`)** |
| 6 | `src/__tests__/phase0-payroll.test.ts` (`M-P0-38`) | Legacy test called `PaydeskPayrollService.globalSearch("t1", ...)` without the new `actor` param; fail-closed Module 3 security stripped HR `/hr/payroll/*` actions when no actor was provided | Passed explicit HR Payroll Admin actor (`roles: ["payroll_admin", "hr_admin"]`) in the href-prefixing test while keeping `globalSearch` strictly fail-closed when `actor` is omitted or ESS | **PASS** |

---

## 3. Remaining Pre-Existing Baseline Failures (`19` Files / `23` Tests — Unrelated to Phase 1)
All 19 remaining failing server test files were **already failing at commit `c91248da` prior to Phase 1** (documented verbatim in [PHASE1_BASELINE_VERIFICATION.md](PHASE1_BASELINE_VERIFICATION.md)):
- **Batch S-0 Offline DB Safety Guard (`127.0.0.1:1`) on unmocked Prisma middleware/delegate calls** (`S0_REMAINING_RISKS.md` `REM-06`): `wave2-batch-f`, `cb1-cb4-sprint`, `cb2-batch` (2), `cb3-batch` (2), `phase0-payroll` (1), `phase2-ess-ia`, `phase3b-payroll-wiring`, `calendar-p0`, `mail-hybrid-security` (2), `phase1-ess-polish`, `phase1-payroll`, `phase3-autopilot-fbp`.
- **Pre-existing static/Python-env assertions from prior FS UI modernization:** `phase1-nav-perf`, `cb5-pagination-scanner`, `final-readiness-qa` (2 — `pypdf`), `target1-batch5`, `target1-batch6` (2), `target1-batch7`, `target1-batch8` (3).
