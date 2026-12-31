# Phase 6 — Employee Self-Service (ESS) Gap Analysis Report

All `22` Phase 6 owned findings were identified from live source-code inspection across `server/`, `CMS/`, and `mobile-app/`.

## Severity Breakdown (Owned Phase 6 Findings)
- **P0 (Critical / Security / Data Integrity):** `7` (`P6-ESS01-001`, `P6-ESS02-001`, `P6-ESS03-001`, `P6-ESS06-001`, `P6-ESS06-002`, `P6-ESS09-001`, `P6-ESS10-001`)
- **P1 (High / Tenant Isolation / UX / Mobile A11y):** `15` (`P6-ESS01-002`, `P6-ESS02-002`, `P6-ESS03-002`, `P6-ESS04-001`, `P6-ESS05-001`, `P6-ESS06-003`, `P6-ESS06-004`, `P6-ESS07-001`, `P6-ESS08-001`, `P6-ESS08-002`, `P6-ESS09-002`, `P6-ESS10-002`, `P6-ESS11-001`, `P6-ESS12-001`, `P6-ESS12-002`)
- **Carried-Forward External/DBA Gates:** `5` (`DEP-001`–`DEP-005`) — preserved honestly as `CODE_COMPLETED_AWAITING_EXTERNAL_APPROVAL`.

## Key Root Causes Closed
1. Duplicate and misordered Express route handlers in `employee-self-service.routes.ts` shadowing `GET /team/manager-changes`.
2. Missing `readEmployeePii()` decryption and masking on `GET /payslips/:id` and `me-payroll` statutory-forms JSON/PDF download.
3. Missing `tenantId` predicates on `findUnique`/`findFirst`/`findMany` ESS queries and fail-open check in `expenses.routes.ts` `DELETE /claims/:id`.
4. Missing URL scheme allowlist (`avatarUrl`), field length bounds, duplicate regularization guard, past-LWD resignation guard, and naive calendar-year FY calculation.
5. `7` `me-*.routes.ts` routers relying only on parent mount middleware instead of self-enforcing `requireAuth` + `resolveTenantContext`.
6. `36` swallowed `try/catch` blocks across `22` CMS `/me/**` hub/tab files hiding real HTTP failures behind fake empty lists.
7. Mobile tab visibility gap on `/me/approvals` (missing `sidebarMenu={false}`), `32px–36px` desktop heights on `MeHubTabBar`/`MeSubTabBar`, and missing `minHeight: 44` on `3` mobile ESS input style blocks.
