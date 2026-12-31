# Phase 5 — P0 & P1 Verification Report

| Finding ID | Priority | Verification Evidence | Result |
|---|---|---|---|
| `P5-MGR01-001` | P0 | `CMS/next.config.ts:505` removed; `GET /me/team/hub` redirects to `/login?redirect=%2Fme%2Fteam%2Fhub` unauthenticated; Playwright E2E **8/8 passed** | VERIFIED |
| `P5-MGR02-001` | P0 | `phase5-manager-portal-security-api.test.ts`: non-direct-report `manager-change-request` returns `403 MANAGER_CHANGE_SCOPE_FORBIDDEN` | VERIFIED |
| `P5-MGR06-001` | P0 | `phase5-manager-portal-security-api.test.ts`: non-report expense approval returns `403 EXPENSE_MANAGER_SCOPE_FORBIDDEN`; `core-finance-crm-helpdesk.test.ts` **7/7** confirms `403 FINANCE_ROLE_REQUIRED` ordering preserved | VERIFIED |
| `P5-MGR06-002` | P0 | `phase5-manager-portal-security-api.test.ts`: raw PAN/bank account stripped & masked; Playwright confirms `Masked PII` badge & `••••9876K` | VERIFIED |
| `P5-MGR08-001` | P0 | `phase5-manager-portal-security-api.test.ts`: `GET /team-workload/employee/:id` returns `403 WORKLOAD_SCOPE_FORBIDDEN`; `/summary` filtered | VERIFIED |
| `P5-MGR09-003` | P0 | `phase5-manager-portal-mobile.test.mjs`: `canOpenHrTimesheets = isHrUser(activeUser)` switches non-HR managers to in-panel `attendance` tab + `<AppInput>` | VERIFIED |
| `P5-MGR01-002` | P1 | `phase5-manager-portal-ui.test.ts`: sidebar exact `/me/team`, `/me/team/hub` hub highlight, `/me/leave/team-calendar` link | VERIFIED |
| `P5-MGR02-002` | P1 | `phase5-manager-portal-security-api.test.ts`: `/team/dashboard` uses `ProbationRecord.count`; `/team/leave-balances` uses `LeaveLedgerEntry`; `SERVER_TSC_EXIT=0` | VERIFIED |
| `P5-MGR02-003` | P1 | `phase5-manager-portal-security-api.test.ts`: `GET /me/team/:id` returns `403 TEAM_SCOPE_FORBIDDEN` for non-report | VERIFIED |
| `P5-MGR03-001` | P1 | `phase5-manager-portal-security-api.test.ts`: `GET /hr/attendance/live` & `/daily-reports` filter by `managerId` | VERIFIED |
| `P5-MGR04-001` | P1 | `phase5-manager-portal-security-api.test.ts` & Playwright E2E: `?scope=direct_reports`, `branchId` holiday filter, `isManager: true` | VERIFIED |
| `P5-MGR05-001` | P1 | `phase5-manager-portal-security-api.test.ts`: `POST /api/shifts` returns `403`; non-report `roster/assign` returns `403 SHIFT_MANAGER_SCOPE_FORBIDDEN` | VERIFIED |
| `P5-MGR06-003` | P1 | `employee-self-service.routes.ts`: `POST /team/profile-changes/:id/action` maps `403`/`404`/`409` cleanly | VERIFIED |
| `P5-MGR07-001/002/003` | P1 | `phase5-manager-portal-security-api.test.ts`: config lock `403 PERFORMANCE_HR_ADMIN_REQUIRED`, OKR `403`, self-review `403 SELF_REVIEW_FORBIDDEN` | VERIFIED |
| `P5-MGR08-002/003` | P1 | `payroll-sheet` returns `403`; `project-progress` scoped; CSV export neutralizes `=CMD` and `+SUM` formula payloads | VERIFIED |
| `P5-MGR09-001/002` | P1 | `phase5-manager-portal-mobile.test.mjs`: 5 manager roles added to `MANAGER_ROLES` only; 7 manager web routes mapped in deep links | VERIFIED |
