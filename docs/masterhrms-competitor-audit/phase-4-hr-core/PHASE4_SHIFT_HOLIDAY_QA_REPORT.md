# PHASE 4 — SHIFT, SCHEDULE & HOLIDAY MANAGEMENT QA REPORT (HR-04 & HR-05)

**Date:** 31 December 2026  
**Modules Covered:** `HR-04` Shift & Work Schedule Management, `HR-05` Holiday & Calendar Management  
**Test Suites Executed:**
- `server/src/tests/phase4-hr02-hr04-attendance-shifts.test.ts` — **20 / 20 PASS**
- `CMS/src/tests/phase4-hr02-hr04-attendance-shifts.test.ts` — **13 / 13 PASS**
- `server/src/tests/phase4-hr03-hr05-leave-holidays.test.ts` — **23 / 23 PASS**
- `CMS/src/tests/phase4-hr03-hr05-leave-holidays.test.ts` — **3 / 3 PASS**
- `tests/e2e/phase4-hr-core.spec.ts` (Tests 3, 4 on Desktop Chromium & Mobile iPhone SE) — **PASS**

## Findings Verified (6 / 6)

| Finding ID | Module | Severity | Description | Verification Status | Test Evidence |
|---|---|---|---|---|---|
| `P4-HR04-001` | HR-04 | **P0** | Shift swap workflow broken: fake no-op HR approval, double-swap roster reversal, peer-consent/self-approval bypass & cross-tenant FK injection | `VERIFIED` | PASS (Server: phase4-hr02-hr04 20/20 + cross-module 12/12; CMS: 13/13; E2E: phase4-hr-core 14/14) |
| `P4-HR04-002` | HR-04 | **P1** | Shift/Roster/Policy engine integrity bugs (unimplemented ShiftRotationPattern CRUD, silent cascade roster delete, missing shift validation/breakMinutes:0 coercion, 'off' roster delete causing false absences, 14 dropped policy fields & dead inactive status) | `VERIFIED` | PASS (Server: phase4-hr02-hr04 20/20 + cross-module 12/12; CMS: 13/13; E2E: phase4-hr-core 14/14) |
| `P4-HR04-003` | HR-04 | **P2** | Roster planner UI ephemeral Open Shifts, 15-employee cap & unassigned weekdays rendered as persisted shifts | `VERIFIED` | PASS (Server: phase4-hr02-hr04 20/20 + cross-module 12/12; CMS: 13/13; E2E: phase4-hr-core 14/14) |
| `P4-HR05-001` | HR-05 | **P1** | GET /holidays applies request pagination skip to branch hydration lookup, wiping branch names on Page 2+ | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR05-002` | HR-05 | **P1** | Holiday duplicate check blocks legitimate multi-branch same-date holidays, missing PUT duplicate check, unvalidated branchIds/type, stale year & local-TZ drift | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR05-003` | HR-05 | **P2** | Holidays UI client-side date range filter truncates Page 2+ & Employee Portal renders literal 'Branch' instead of server branchNames | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |

## Key Behavioral Proof Points
- **Atomic Shift Swaps (`P4-HR04-001`):** Both `hr-attendance.routes.ts` and `shifts.routes.ts` claim `pending_manager` atomically inside `$transaction`, upsert swapped `ShiftRoster` rows for both employees, reject `pending_peer` & double-approval (`409`), block requester/target self-approval (`403`), enforce `assertMonthUnlocked` (`423`), and log audit + notifications.
- **Shift Rotation Patterns & Roster Safety (`P4-HR04-002`, `P4-HR04-003`):** Full tenant-scoped CRUD + assignment + generation endpoints added under `/api/shifts/rotations*`; shift deletion checks `rosterCount` (`409`); `"off"` marks `weekly_off` instead of deleting roster; `hz-shift-planner.tsx` removes the hardcoded 15-employee cap.
- **Multi-Branch & UTC Holiday Integrity (`P4-HR05-001..003`):** `GET /holidays` no longer applies request pagination `skip` to `branch.findMany`; separate branches can hold holidays on the same date; `PUT` validates duplicates; `branchIds` verified against `tenantId`; UTC year/day bounds prevent timezone drift; Employee Portal displays server `branchNames`.
