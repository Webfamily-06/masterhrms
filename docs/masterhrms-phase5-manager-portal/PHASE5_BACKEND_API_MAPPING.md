# Phase 5 — Backend API Mapping

| Method & Endpoint | Router File | Manager Scope / Security Control |
|---|---|---|
| `GET /api/v1/me/team` | `employee-self-service.routes.ts` | `managerId = req.employee.id`, `?status=active|all`, enriched with `todayAttendance` |
| `GET /api/v1/me/team/dashboard` | `employee-self-service.routes.ts` | KPI summary + `probationRecord.count` (no nonexistent `probationEndDate`) |
| `GET /api/v1/me/team/approvals` | `employee-self-service.routes.ts` | PII-masked `changeRequests` + all 8 queues + optional OOO-delegated leaves |
| `GET /api/v1/me/team/attendance` | `employee-self-service.routes.ts` | Direct-report attendance log (last 14 days default, bounded `take: 500`) |
| `GET /api/v1/me/team/leave-balances` | `employee-self-service.routes.ts` | Latest balances from `LeaveLedgerEntry` (not nonexistent `leaveBalance`) |
| `GET /api/v1/me/team/shifts` | `employee-self-service.routes.ts` | Direct-report `shiftRoster` and `shiftSwapRequest` records |
| `GET /api/v1/me/team/reports/summary` | `employee-self-service.routes.ts` | JSON + `?format=csv` with `escapeTeamCsvCell` formula injection neutralization |
| `GET /api/v1/me/team/:employeeId` | `employee-self-service.routes.ts` | Mounted after static `/team/*`; safe non-PII projection; `403 TEAM_SCOPE_FORBIDDEN` |
| `POST /api/v1/me/team/profile-changes/:id/action` | `employee-self-service.routes.ts` | Proper HTTP status mapping (`403` / `404` / `409`) |
| `POST /api/v1/me/organization/manager-change-request` | `employee-self-service.routes.ts` | Self / direct-report / HR-admin check (`403 MANAGER_CHANGE_SCOPE_FORBIDDEN`) |
| `GET /api/v1/hr/attendance/live` & `/daily-reports` | `hr-attendance.routes.ts` | Scoped to `callerManagerEmployeeId` (counts, records, yearly trends, task counts) |
| `GET /api/v1/me/leave/team-calendar` | `me-leave.routes.ts` | Supports `?scope=direct_reports`, `branchId` holiday filter, `isManager` flag |
| `POST/PUT/DELETE /api/shifts`, `/reconcile`, `/rotations*` | `shifts.routes.ts` | Strict HR/Admin only (`requireStrictShiftHrAdmin`) |
| `GET /api/shifts/roster`, `POST /roster/assign`, `bulk-assign`, `swaps` | `shifts.routes.ts` | Manager direct-report scoped (`403 SHIFT_MANAGER_SCOPE_FORBIDDEN` / `SHIFT_SWAP_SCOPE_FORBIDDEN`) |
| `GET /api/expenses/claims`, `PUT /claims/:id/status`, `POST /claims/:id/approve` | `expenses.routes.ts` | `FINANCE_ROLE_REQUIRED` checked first; `managerId === actorEmp.id` (`403 EXPENSE_MANAGER_SCOPE_FORBIDDEN`) |
| `POST /api/okr/objectives`, `/checkins`, `/reviews` | `okr.routes.ts` | Manager direct-report scoped (`403 OKR_*_SCOPE_FORBIDDEN`) |
| `/api/v1/hr/performance/*` | `hr-performance.routes.ts` | Tenant config locked (`403 PERFORMANCE_HR_ADMIN_REQUIRED`); overview/goals/reviews/PIPs direct-report scoped |
| `GET /api/v1/me/performance/team/goals`, `GET/POST /team/reviews` | `me-performance.routes.ts` | Direct-report only; self-review blocked (`403 SELF_REVIEW_FORBIDDEN`) |
| `GET /api/team-workload/{summary,matrix,rebalance,employee/:id}` | `team-workload.routes.ts` | Scoped via `resolveWorkloadAllowedEmployeeIds` (`403 WORKLOAD_SCOPE_FORBIDDEN`) |
| `GET /api/smart-reports/project-progress` & `/payroll-sheet` | `smart-reports.routes.ts` | `project-progress` owner/dept-scoped; `payroll-sheet` `403` for managers |
