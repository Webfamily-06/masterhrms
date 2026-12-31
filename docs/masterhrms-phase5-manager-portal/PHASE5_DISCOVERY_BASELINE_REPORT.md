# Phase 5 — Discovery Baseline Report (Manager Portal)

**Date:** 2026-12-31  
**Scope:** Manager Portal (`MGR-01`–`MGR-09`) + Eligible Repo-Side Hardening (`DEP-001`–`DEP-005`)  
**Workspace:** `c:\Users\TSV Global Solutions\Documents\hrms` (`main`, HEAD `295a5181`)

## Verified Repository Inventory (Live Scan)

| Metric | Phase 5 Baseline Count | Notes |
|---|---|---|
| Total Next.js CMS Pages | 711 | 86 manager-relevant; 5 explicit `/manager`/`/team` routes |
| Explicit Manager/Team Web Routes | 5 | `/manager-hub`, `/me/team`, `/me/team/hub`, `/me/leave/team-calendar`, `/hr/organization/manager-changes` |
| Total Express Backend Routers | 196 | 55 manager-relevant (1,441 endpoints) |
| Manager-Relevant Services | 118 | Verified across `server/src/services/` |
| Prisma Models (Manager-Relevant) | 79 | 73 directly `tenantId`-scoped |
| Mobile Files (`mobile-app/`) | 57 | Manager hub panel, roles, deep links, API client |
| Migration Entries (`server/prisma/migrations/`) | 40 | 7 staged Target 1 additive migrations verified (0 destructive DDL) |

## Prior Phase Baseline Reconciled

- **Phase 1** (Core Foundation): 7/7 modules completed.
- **Phase 2** (Super Admin Portal): 15/15 modules completed.
- **Phase 3** (Company Admin Portal): 22/22 modules completed (`62/62` findings).
- **Phase 4** (HR Core Modules): 9/9 modules completed in owned engineering scope (`77/77` executable findings, 25/25 deliverables).
- **Carried-Forward Open Gates:** `DEP-001`..`DEP-005` preserved honestly from Phases 1–4.

## Key Live Defects Found Before Phase 5 Edits

1. `CMS/next.config.ts:505` redirected `/me/team/hub` → `/me/team` (HTTP 307), making Manager Command Hub unreachable (**P0 `P5-MGR01-001`**, caught by Playwright E2E!).
2. `POST /api/v1/me/organization/manager-change-request` accepted arbitrary `employeeId` without HR/direct-report check (**P0 `P5-MGR02-001`**).
3. `GET /api/v1/me/team/approvals` returned raw unmasked `employeeChangeRequest` PII and omitted shift swap, WFH, overtime, expense, encashment, and delegated queues (**P0 `P5-MGR06-002`**).
4. `GET /api/v1/hr/attendance/live` & `/daily-reports` lacked `callerManagerEmployeeId` scoping (**P1 `P5-MGR03-001`**).
5. `shifts.routes.ts` allowed plain managers to mutate tenant-wide shift definitions/rotations and assign/act on non-reports (**P1 `P5-MGR05-001`**).
6. `expenses.routes.ts` skipped `claim.employee.managerId === actorEmp.id` check for manager-tier approvals (**P0 `P5-MGR06-001`**).
7. `okr.routes.ts` and `hr-performance.routes.ts` lacked strict direct-report scoping and HR-only locks on cycles/indicators/categories/budget (**P1 `P5-MGR07-001`, `P5-MGR07-002`**).
8. `team-workload.routes.ts` left `GET /employee/:employeeId` unguarded (**P0 `P5-MGR08-001`**).
9. Mobile `EssManagerHubPanel` `"Team Timesheets"` button pushed `/hr/timesheets` (blocked for non-HR managers), `MANAGER_ROLES` missed 5 manager role tokens, and `translateWebRouteToMobile` missed manager routes (**P0 `P5-MGR09-001..003`**).
