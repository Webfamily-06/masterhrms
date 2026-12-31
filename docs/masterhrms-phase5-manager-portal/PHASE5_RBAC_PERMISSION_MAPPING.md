# Phase 5 — RBAC & Permission Mapping

| Actor Tier | Permitted Scope | Explicitly Denied |
|---|---|---|
| Plain Employee | Own ESS data, own OKR check-ins, own team calendar | Manager approval actions, team workload, shift admin, performance admin |
| Reporting Manager (`manager`, `teamlead`, `departmenthead`, `depthead`, `storemanager`, `operationsmanager`, `projectmanager`) | Direct reports (`managerId === callerEmp.id`), masked PII change-request review, manager-tier expense approval, own/report workload & OKRs | Non-direct-report mutations (`403`), self-approval/self-review (`403`), `finance_approve` (`403 FINANCE_ROLE_REQUIRED`), shift definition/rotation CRUD (`403`), performance cycle/indicator/category/budget mutations (`403 PERFORMANCE_HR_ADMIN_REQUIRED`), `payroll-sheet` report (`403`), `/hr/timesheets` on mobile (unless `isHrUser`) |
| HR / Admin | Full tenant-scoped HR administration | Cross-tenant access (`403`), `AuditLog` mutation (`403 AUDIT_LOG_IMMUTABLE`) |
| Finance Admin | Finance-tier expense approval (`finance_approve`) and payroll-authorized claims | Self-approval (`403 SELF_APPROVAL_FORBIDDEN`) |

**Mobile Role Separation Verified:** `departmenthead`, `depthead`, `storemanager`, `operationsmanager`, and `projectmanager` were added exclusively to `MANAGER_ROLES` in `mobile-app/utils/roles.ts` and are **never** elevated into `isHrUser`.
