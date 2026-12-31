# Phase 5 — Backend Implementation Report

## New Hardening Modules & Runbooks (`DEP-001`–`DEP-005`)

- `server/scripts/archive-local-uploads.mjs` — Read-only local media archival tool (`--dry-run` default, AES-256-GCM random 12B IV + 16B tag, SHA-256 manifest, symlink escape abort, zero secret logging).
- `server/src/lib/audit-immutability-guard.ts` — App-layer `AuditLog` append-only guard (`403 AUDIT_LOG_IMMUTABLE`).
- `server/src/facade/prisma-proxy.facade.ts` — Wired `wrapAuditLogDelegate` into active tenant context proxy delegation.
- `server/prisma/migrations/staged_p1_audit005_immutability_trigger.sql` — Unexecuted staged DB-layer trigger + FK hardening proposal.
- `docs/runbooks/DEP001_BACKUP_DR_OWNER_RUNBOOK.md`, `DEP002_STAGED_MIGRATIONS_DBA_RUNBOOK.md`, `DEP003_REDIS_AND_PII_ROTATION_RUNBOOK.md`.

## Manager Portal Route Hardening & Features

- `server/src/routes/employee-self-service.routes.ts` — Enriched `/team`; added `/team/dashboard` (`ProbationRecord.count`), `/team/attendance`, `/team/leave-balances` (`LeaveLedgerEntry`), `/team/shifts`, `/team/reports/summary` (JSON + formula-safe CSV), `/team/:employeeId` (safe non-PII); masked PII & added all 8 queues + optional delegation to `/team/approvals`; proper HTTP status mapping on `/team/profile-changes/:id/action`; fixed `POST /organization/manager-change-request` IDOR.
- `server/src/routes/hr-attendance.routes.ts` — Scoped `/live` and `/daily-reports` (including yearly trend & project tasks) to `callerManagerEmployeeId`.
- `server/src/routes/me-leave.routes.ts` — Added `?scope=direct_reports`, branch-filtered holidays, and `isManager` on `/team-calendar`.
- `server/src/routes/shifts.routes.ts` — Added `requireStrictShiftHrAdmin` on definitions/reconcile/rotations; direct-report scoped roster & swap actions (`managerId: true`).
- `server/src/routes/expenses.routes.ts` — Added `managerId` check in `assertNotSelfExpenseClaim` and scoped `GET /claims`; preserved `FINANCE_ROLE_REQUIRED` ordering ahead of scope checks.
- `server/src/routes/okr.routes.ts` — Direct-report scoping on `POST /objectives`, `POST /checkins`, `POST /reviews`.
- `server/src/routes/hr-performance.routes.ts` — Router-level HR-only lock on cycles/indicators/goal-types/categories/budget; direct-report scoping on overview, goals, reviews (`GET`/`POST`/`PUT`/`PATCH`/`DELETE`/`conduct`/`notify`), and PIPs (`GET`/`POST`/`conclude`).
- `server/src/routes/me-performance.routes.ts` — Added `GET /team/goals`, `GET /team/reviews`, `POST /team/reviews` (self-review blocked).
- `server/src/routes/team-workload.routes.ts` — Scoped `/summary`, `/matrix`, `/rebalance`, and guarded `/employee/:employeeId`.
- `server/src/routes/smart-reports.routes.ts` & `server/src/services/smart-reports.service.ts` — Scoped `project-progress` to owner/department for non-HR managers.
