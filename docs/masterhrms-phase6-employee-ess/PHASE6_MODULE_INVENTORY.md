# Phase 6 — Employee Self-Service (ESS) Module Inventory

| Module ID | Module Name | Canonical CMS Route | Primary Backend Router(s) | Mobile Parity | Owned Findings | Status |
|---|---|---|---|---|---|---|
| ESS-01 | Employee Dashboard & Personal Workspace | `/me/dashboard` | `employee-self-service.routes.ts` | `app/(tabs)/home/index.tsx` | `P6-ESS01-001`, `P6-ESS01-002` | VERIFIED |
| ESS-02 | My Profile & Personal Information | `/me/profile` | `employee-self-service.routes.ts` | `app/(tabs)/profile/index.tsx`, `ProfileChangeRequestForm.tsx` | `P6-ESS02-001`, `P6-ESS02-002` | VERIFIED |
| ESS-03 | Attendance & Time Tracking | `/me/attendance` | `employee-self-service.routes.ts`, `me-attendance.routes.ts` | `app/(tabs)/attendance/index.tsx`, `smart-punch-panel.tsx` | `P6-ESS03-001`, `P6-ESS03-002` | VERIFIED |
| ESS-04 | Leave & Time-off Management | `/me/leave` | `me-leave.routes.ts`, `employee-self-service.routes.ts` | `app/sheets/apply-leave.tsx`, `attendance-break-leave-widgets.tsx` | `P6-ESS04-001` | VERIFIED |
| ESS-05 | Shifts, Schedules & Work Calendar | `/me/attendance?tab=shifts` | `shifts.routes.ts`, `me-collaboration.routes.ts` | `app/apps/calendar.tsx`, `workforce-panels.tsx` | `P6-ESS05-001` | VERIFIED |
| ESS-06 | Salary, Payroll & Payslips | `/me/payroll` | `me-payroll.routes.ts`, `employee-self-service.routes.ts` | `app/(tabs)/pay/index.tsx`, `app/ess/payslip/[id].tsx` | `P6-ESS06-001`–`004` | VERIFIED |
| ESS-07 | Expenses & Reimbursements | `/me/payroll?tab=claims` | `expenses.routes.ts`, `me-payroll.routes.ts` | `app/sheets/submit-claim.tsx`, `finance-panels.tsx` | `P6-ESS07-001` | VERIFIED |
| ESS-08 | Employee Documents & Certificates | `/me/documents` | `me-documents.routes.ts` | `app/ess/[module].tsx`, `ess-parity-panels.tsx` | `P6-ESS08-001`, `P6-ESS08-002` | VERIFIED |
| ESS-09 | Requests, Approvals & Employee Services | `/me/approvals`, `/me/lifecycle` | `employee-self-service.routes.ts`, `me-lifecycle.routes.ts` | `app/(tabs)/requests/index.tsx`, `manager-and-parity-panels.tsx` | `P6-ESS09-001`, `P6-ESS09-002` | VERIFIED |
| ESS-10 | Performance, Goals & Learning | `/me/performance`, `/me/training` | `me-performance.routes.ts`, `me-training.routes.ts` | `components/ess/growth-panels.tsx` | `P6-ESS10-001`, `P6-ESS10-002` | VERIFIED |
| ESS-11 | Notifications, Communication & Announcements | `/me/notifications`, `/me/organization` | `me-collaboration.routes.ts`, `announcements.routes.ts` | `people-holidays-announcements.tsx` | `P6-ESS11-001` | VERIFIED |
| ESS-12 | Employee Settings, Helpdesk & Mobile ESS | `/me/helpdesk`, `/me/assets`, `/me/settings` | `helpdesk.routes.ts`, `me-assets.routes.ts` | `app/ess/[module].tsx`, `field-ops-panel.tsx` | `P6-ESS12-001`, `P6-ESS12-002` | VERIFIED |
