# Phase 18.1 — Backend Test Reconciliation Report

**Date:** 2026-12-14  
**Target Suite:** `server/` (`vitest run --passWithNoTests`)  
**Outcome:** **49 / 49 Test Files Passed | 386 / 386 Tests Passed | 0 Skipped**

---

## 1. Reconciled Baseline Failures

### A. `server/src/tests/ecosystem-integration.test.ts`
- **Previous Failure:** `TypeError: db.workspaceRole.findMany is not a function` at `server/src/services/tenant-lifecycle-sync.service.ts:287`.
- **Root Cause:** Commit `b71ed7ca` updated `syncTenantEntitlementsAndRoles` in `tenant-lifecycle-sync.service.ts` to query `db.workspaceRole.findMany(...)` to sync permissions across `HR Manager`, `HR Admin`, and `HR` workspace roles, whereas the existing Prisma mock in `ecosystem-integration.test.ts` only stubbed `workspaceRole.findFirst`.
- **Fix Applied (`server/src/tests/ecosystem-integration.test.ts`):**
  1. Added `mockWorkspaceRoleFindMany` to the `../prisma` mock (`workspaceRole.findMany`) and reset it in `beforeEach`.
  2. Handled Prisma case-insensitive `{ equals: "Employee", mode: "insensitive" }` lookup in `mockWorkspaceRoleFindFirst`.
  3. Configured `mockWorkspaceRoleFindMany` in the sync test to return `[{ id: "role-hr", name: "HR Manager" }]` and added positive assertions verifying `HR Manager` receives HRM + enabled-module project permissions while excluding unenabled `finance` permissions, preserving all prior assertions.

### B. `server/src/services/__tests__/fiscal-einvoice.test.ts`
- **Previous Failure:** `AssertionError: expected 30 to be 26` at `fiscal-einvoice.test.ts:797`.
- **Root Cause:** Commits `f24809a0` and `159c685c` legitimately added 4 routes to `invoicesRouter` (`GET /template-settings`, `PUT /template-settings`, `POST /template-settings/sample-pdf`, and `GET /public/client/statement`) on top of the 23 original + 3 e-invoice routes (total **30 routes**), while the hardcoded length check still expected `26`.
- **Fix Applied (`server/src/services/__tests__/fiscal-einvoice.test.ts`):**
  - Updated the route preservation test to verify all **30** registered `invoicesRouter` endpoints explicitly, including `/template-settings`, `/template-settings/sample-pdf`, `GET /:id/pdf`, `POST /:id/payments`, `GET /pos/sales`, `POST /pos/sales`, `GET /public/client/statement`, `GET /public/:id`, `POST /public/:id/pay`, plus all recurring and e-invoice ZATCA / EU EN-16931 routes.

---

## 2. Verification Command & Output Summary

```powershell
npm --prefix server run test
```

- **Test Files:** `49 passed (49)`
- **Tests:** `386 passed (386)`
- **Duration:** `9.85s` (`collect 57.79s`, `tests 44.38s`)
- **Skipped Tests:** `0`
