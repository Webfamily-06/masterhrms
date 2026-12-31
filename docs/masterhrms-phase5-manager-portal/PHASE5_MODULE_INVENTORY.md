# Phase 5 — Manager Portal Module Inventory

| Module ID | Module Name | Web Routes | Primary Backend Routers | Mobile Panel / Entry | Status |
|---|---|---|---|---|---|
| `MGR-01` | Manager Command Hub & Navigation | `/manager-hub`, `/me/team/hub` | `employee-self-service.routes.ts` | `EssManagerHubPanel` (`/ess/manager-hub`) | COMPLETED |
| `MGR-02` | Direct Reports & Org Changes | `/me/team` | `employee-self-service.routes.ts` | `EssManagerHubPanel` (`team` tab) | COMPLETED |
| `MGR-03` | Team Attendance & Daily Reports | `/me/team/hub?tab=attendance` | `hr-attendance.routes.ts`, `employee-self-service.routes.ts` | `EssManagerHubPanel` (`attendance` tab) | COMPLETED |
| `MGR-04` | Team Leave & Absence Calendar | `/me/leave/team-calendar` | `me-leave.routes.ts`, `employee-self-service.routes.ts` | `/ess/leave` | COMPLETED |
| `MGR-05` | Team Shifts & Shift Swaps | `/me/team/hub?tab=shifts` | `shifts.routes.ts`, `employee-self-service.routes.ts` | `EssManagerHubPanel` (`approvals` tab) | COMPLETED |
| `MGR-06` | Unified Approvals & Expenses | `/me/approvals`, `/me/team/hub` | `employee-self-service.routes.ts`, `expenses.routes.ts` | `EssManagerHubPanel` (`approvals` + `history`) | COMPLETED |
| `MGR-07` | Team Performance & OKRs | `/me/performance` | `okr.routes.ts`, `hr-performance.routes.ts`, `me-performance.routes.ts` | `/ess/performance` | COMPLETED |
| `MGR-08` | Team Workload & Reports | `/me/team/hub` (CSV export) | `team-workload.routes.ts`, `smart-reports.routes.ts`, `employee-self-service.routes.ts` | API-backed | COMPLETED |
| `MGR-09` | Mobile Manager Portal & Deep Links | Cross-platform parity | Shared backend APIs | `roles.ts`, `hrms-api.ts`, `notification-deep-link.ts`, `manager-and-parity-panels.tsx` | COMPLETED |
