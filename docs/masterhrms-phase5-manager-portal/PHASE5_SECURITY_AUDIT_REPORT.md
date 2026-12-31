# Phase 5 — Security Audit Report

## Security Controls Hardened & Verified

1. **IDOR Closure (`P5-MGR02-001`, `P5-MGR02-003`, `P5-MGR08-001`):**
   - `POST /api/v1/me/organization/manager-change-request` blocks targeting non-direct-reports (`403 MANAGER_CHANGE_SCOPE_FORBIDDEN`).
   - `GET /api/v1/me/team/:employeeId` enforces direct-report scope & safe non-PII select (`403 TEAM_SCOPE_FORBIDDEN`).
   - `GET /api/team-workload/employee/:employeeId` enforces HR/self/direct-manager check (`403 WORKLOAD_SCOPE_FORBIDDEN`).
2. **PII Redaction (`P5-MGR06-002`):**
   - `GET /api/v1/me/team/approvals` masks `pan`, `aadhaar`, `bankAccount`, `bankIfsc`, `uan`, `esiNumber` inside `employeeChangeRequest` payloads for managers.
3. **Privilege Separation & Segregation of Duties (`P5-MGR05-001`, `P5-MGR06-001`, `P5-MGR07-001/002/003`):**
   - `shifts.routes.ts` locks tenant-wide shift definition/rotation mutations strictly to HR/Admin.
   - `expenses.routes.ts` validates `FINANCE_ROLE_REQUIRED` before scope checks and requires `managerId === actorEmp.id` for manager-tier approvals.
   - `hr-performance.routes.ts` locks `/cycles*`, `/indicators*`, `/goal-types*`, `/indicator-categories*`, `/gamification/budget` to HR/Admin (`403 PERFORMANCE_HR_ADMIN_REQUIRED`) and blocks self-review (`403 SELF_REVIEW_FORBIDDEN`).
   - `smart-reports.routes.ts` denies `payroll-sheet` to managers (`403`) and scopes `project-progress`.
4. **CSV Formula Injection Neutralization (`P5-MGR08-003`):**
   - `escapeTeamCsvCell` prefixes values beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
5. **AuditLog Immutability (`DEP-002 / P1-AUDIT-005`):**
   - App-layer `AuditLogImmutableError` (`403 AUDIT_LOG_IMMUTABLE`) blocks `update`, `updateMany`, `delete`, `deleteMany`, and `upsert` on `AuditLog` via `prisma-proxy.facade.ts` while allowing reads and append-only `create`/`createMany`.
   - DB-layer PostgreSQL trigger staged in `server/prisma/migrations/staged_p1_audit005_immutability_trigger.sql` (unexecuted; DBA approval pending).
6. **Symlink Escape Prevention (`DEP-001`):**
   - `server/scripts/archive-local-uploads.mjs` aborts on symlinks resolving outside `--source` and never logs key material.
