# MASTERHRMS — Complete Web-to-Mobile Feature Mapping (Post-Implementation Verified)

**Audit & Implementation Date:** 2026-12-14  
**Total Mapped Portal Entries:** 338 (232 HR + 106 Employee, representing 335 unique URLs).  

## Mobile Implementation Breakdown (Stage 7–9 Complete)
| Status / Classification | HR | Employee | Shared Unique | Total Entries |
|---|---:|---:|---:|---:|
| Native screens (`NATIVE_MOBILE_SCREEN`) | 35 | 5 | 0 | 40 |
| Adapted screens (`MOBILE_ADAPTED_SCREEN`) | 151 | 84 | 0 | 235 |
| Shared screens (`SHARED_REUSABLE_SCREEN`) | 15 | 11 | 23 | 26 |
| Modal workflows (`MOBILE_MODAL_OR_DRAWER`) | 3 | 2 | 0 | 5 |
| Web fallback (`MOBILE_WEB_FALLBACK_REQUIRED`) | 13 | 0 | 0 | 13 |
| Not applicable (`NOT_APPLICABLE_WITH_JUSTIFICATION`) | 15 | 4 | 0 | 19 |
| Pending (`PENDING_IMPLEMENTATION`) | 0 | 0 | 0 | 0 |
| **Total** | **232** | **106** | **23** | **338** |

## Full Page-by-Page Mapping Registry
> Machine-readable JSON: [web-to-mobile-mapping.json](./web-to-mobile-mapping.json)

| Portal | Web Route | Web Source | Classification | Mobile Screen | Mobile Route | Mobile File |
|---|---|---|---|---|---|---|
| HR | `/calendar` | `calendar/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Calendar | `/apps/calendar` | `app/apps/calendar.tsx` |
| HR | `/email` | `email/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Mail Inbox | `/apps/mail` | `app/apps/mail.tsx` |
| HR | `/hr/ai-agents` | `hr/ai-agents/page.tsx` | `MOBILE_ADAPTED_SCREEN` | AI Agent Governance & Undo | `/hr/ai-agents` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/analytics/people-ai` | `hr/analytics/people-ai/page.tsx` | `MOBILE_ADAPTED_SCREEN` | People Analytics & AI Copilot | `/hr/people-ai` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/approvals` | `hr/approvals/page.tsx` | `NATIVE_MOBILE_SCREEN` | HR Approvals Hub | `/hr/approvals` | `app/hr/[module].tsx (HrApprovalsPanel)` |
| HR | `/hr/assets/depreciation` | `hr/assets/depreciation/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Assets Management | `/hr/assets` | `app/hr/[module].tsx (HrAssetsPanel)` |
| HR | `/hr/assets` | `hr/assets/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Assets Management | `/hr/assets` | `app/hr/[module].tsx (HrAssetsPanel)` |
| HR | `/hr/assets/requests-maintenance` | `hr/assets/requests-maintenance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Assets Management | `/hr/assets` | `app/hr/[module].tsx (HrAssetsPanel)` |
| HR | `/hr/assets/types` | `hr/assets/types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Assets Management | `/hr/assets` | `app/hr/[module].tsx (HrAssetsPanel)` |
| HR | `/hr/assets/[id]` | `hr/assets/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Assets Management | `/hr/assets` | `app/hr/[module].tsx (HrAssetsPanel)` |
| HR | `/hr/attendance/daily-reports` | `hr/attendance/daily-reports/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Daily Work Reports | `/hr/attendance` | `components/hr/operations-panels.tsx` |
| HR | `/hr/attendance/devices` | `hr/attendance/devices/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/attendance/kiosk` | `hr/attendance/kiosk/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/live` | `hr/attendance/live/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/matrix` | `hr/attendance/matrix/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/overtime` | `hr/attendance/overtime/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance` | `hr/attendance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Module (attendance) | `/hr` | `app/hr/index.tsx` |
| HR | `/hr/attendance/policies` | `hr/attendance/policies/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/records` | `hr/attendance/records/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/regularizations` | `hr/attendance/regularizations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/shift-swaps` | `hr/attendance/shift-swaps/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Shift Swap Approvals | `/hr/attendance` | `components/hr/operations-panels.tsx` |
| HR | `/hr/attendance/shifts` | `hr/attendance/shifts/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/smart` | `hr/attendance/smart/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/attendance/timesheet` | `hr/attendance/timesheet/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/attendance/timesheets` | `hr/attendance/timesheets/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/timesheets` | `app/hr/timesheets.tsx` |
| HR | `/hr/attendance/verification` | `hr/attendance/verification/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Geofence / IP / QR Rules | `/hr/attendance` | `components/hr/operations-panels.tsx` |
| HR | `/hr/attendance/wfh` | `hr/attendance/wfh/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Attendance & Shifts | `/hr/attendance` | `app/hr/[module].tsx (HrAttendancePanel)` |
| HR | `/hr/awards` | `hr/awards/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/benefits` | `hr/benefits/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Benefits & ESOPs | `/hr/benefits` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/calendar` | `hr/calendar/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Calendar | `/apps/calendar` | `app/apps/calendar.tsx` |
| HR | `/hr/chat/calls` | `hr/chat/calls/page.tsx` | `SHARED_REUSABLE_SCREEN` | Call Log & Pre-Call | `/chat` | `app/chat/index.tsx` |
| HR | `/hr/chat/contacts` | `hr/chat/contacts/page.tsx` | `SHARED_REUSABLE_SCREEN` | Chat Contacts | `/chat/new-chat` | `app/chat/new-chat.tsx` |
| HR | `/hr/chat/groups` | `hr/chat/groups/page.tsx` | `SHARED_REUSABLE_SCREEN` | Group Chats | `/chat/create-group` | `app/chat/create-group.tsx` |
| HR | `/hr/chat` | `hr/chat/page.tsx` | `SHARED_REUSABLE_SCREEN` | Team Chat Inbox | `/chat` | `app/chat/index.tsx` |
| HR | `/hr/communications/whatsapp-bot` | `hr/communications/whatsapp-bot/page.tsx` | `MOBILE_ADAPTED_SCREEN` | WhatsApp ESS Bot Admin | `/hr/whatsapp-bot` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/compliance/clra` | `hr/compliance/clra/page.tsx` | `MOBILE_ADAPTED_SCREEN` | CLRA Contractors & Workers | `/hr/compliance` | `components/hr/talent-org-panels.tsx` |
| HR | `/hr/compliance/posh-calendar` | `hr/compliance/posh-calendar/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Statutory Filing Calendar | `/hr/compliance` | `components/hr/talent-org-panels.tsx` |
| HR | `/hr/dashboard` | `hr/dashboard/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/documents/acknowledgements` | `hr/documents/acknowledgements/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/categories` | `hr/documents/categories/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/compliance` | `hr/documents/compliance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/contract-templates/create` | `hr/documents/contract-templates/create/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/documents/contract-templates` | `hr/documents/contract-templates/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/contract-templates/[id]/edit` | `hr/documents/contract-templates/[id]/edit/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/documents/contract-templates/[id]` | `hr/documents/contract-templates/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/contract-types` | `hr/documents/contract-types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/contracts` | `hr/documents/contracts/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/letters` | `hr/documents/letters/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents` | `hr/documents/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/templates/create` | `hr/documents/templates/create/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/documents/templates` | `hr/documents/templates/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/documents/templates/[id]/edit` | `hr/documents/templates/[id]/edit/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/documents/templates/[id]` | `hr/documents/templates/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/employees/import` | `hr/employees/import/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/employees/new` | `hr/employees/new/page.tsx` | `MOBILE_MODAL_OR_DRAWER` | Add Employee Sheet | `/sheets/add-employee` | `app/sheets/add-employee.tsx` |
| HR | `/hr/employees` | `hr/employees/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Employee Directory | `/hr/employees` | `app/hr/[module].tsx (HrEmployeesPanel)` |
| HR | `/hr/employees/[id]/edit` | `hr/employees/[id]/edit/page.tsx` | `NATIVE_MOBILE_SCREEN` | Employee Dossier Detail | `/hr/employees/[id]` | `app/hr/employees/[id].tsx` |
| HR | `/hr/employees/[id]` | `hr/employees/[id]/page.tsx` | `NATIVE_MOBILE_SCREEN` | Employee Dossier Detail | `/hr/employees/[id]` | `app/hr/employees/[id].tsx` |
| HR | `/hr/engagement` | `hr/engagement/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Engagement Suite | `/hr/engagement` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/field/monitoring` | `hr/field/monitoring/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Field Monitoring & SOS | `/hr/field-ops` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/field/sales-ops` | `hr/field/sales-ops/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Field Sales Ops & Devices | `/hr/field-ops` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/files` | `hr/files/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Documents & Vault | `/hr/documents` | `app/hr/[module].tsx (HrDocumentsPanel)` |
| HR | `/hr/integrations/enterprise` | `hr/integrations/enterprise/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Enterprise Integrations | `/hr/enterprise-integrations` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/leave/applications` | `hr/leave/applications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Leave Management | `/hr/leave` | `app/hr/[module].tsx (HrLeavePanel)` |
| HR | `/hr/leave/balances` | `hr/leave/balances/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Leave Management | `/hr/leave` | `app/hr/[module].tsx (HrLeavePanel)` |
| HR | `/hr/leave/encashment-compoff` | `hr/leave/encashment-compoff/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Leave Management | `/hr/leave` | `app/hr/[module].tsx (HrLeavePanel)` |
| HR | `/hr/leave` | `hr/leave/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Leave Management | `/hr/leave` | `app/hr/[module].tsx (HrLeavePanel)` |
| HR | `/hr/leave/policies` | `hr/leave/policies/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Leave Management | `/hr/leave` | `app/hr/[module].tsx (HrLeavePanel)` |
| HR | `/hr/leave/types` | `hr/leave/types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Leave Management | `/hr/leave` | `app/hr/[module].tsx (HrLeavePanel)` |
| HR | `/hr/lifecycle/appeals` | `hr/lifecycle/appeals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/complaints` | `hr/lifecycle/complaints/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/exit-intelligence` | `hr/lifecycle/exit-intelligence/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Exit 2.0 & Alumni | `/hr/exit-intelligence` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/lifecycle/exits` | `hr/lifecycle/exits/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/notice-period` | `hr/lifecycle/notice-period/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle` | `hr/lifecycle/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/probation` | `hr/lifecycle/probation/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/promotions` | `hr/lifecycle/promotions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/resignations` | `hr/lifecycle/resignations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/terminations` | `hr/lifecycle/terminations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/transfers` | `hr/lifecycle/transfers/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/trips` | `hr/lifecycle/trips/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/trips/[id]/expenses` | `hr/lifecycle/trips/[id]/expenses/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/lifecycle/warnings` | `hr/lifecycle/warnings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Lifecycle & Exits | `/hr/lifecycle` | `app/hr/[module].tsx (HrLifecyclePanel)` |
| HR | `/hr/meetings/action-items` | `hr/meetings/action-items/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Module (meetings) | `/hr` | `app/hr/index.tsx` |
| HR | `/hr/meetings` | `hr/meetings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR & Zoom Meetings | `/hr/meetings` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/meetings/rooms` | `hr/meetings/rooms/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Module (meetings) | `/hr` | `app/hr/index.tsx` |
| HR | `/hr/meetings/types` | `hr/meetings/types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Module (meetings) | `/hr` | `app/hr/index.tsx` |
| HR | `/hr/meetings/[id]` | `hr/meetings/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Module (meetings) | `/hr` | `app/hr/index.tsx` |
| HR | `/hr/notifications` | `hr/notifications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Notifications Center | `/ess/notifications` | `components/notifications/reanimated-notifications-center.tsx` |
| HR | `/hr/organization/announcements` | `hr/organization/announcements/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr/organization/award-types` | `hr/organization/award-types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr/organization/branches` | `hr/organization/branches/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Employee Directory | `/hr/employees` | `app/hr/[module].tsx (HrEmployeesPanel)` |
| HR | `/hr/organization/career-page-seo` | `hr/organization/career-page-seo/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/organization/certificate-branding` | `hr/organization/certificate-branding/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/organization/certificate-designer/[templateId]` | `hr/organization/certificate-designer/[templateId]/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/organization/certificate-templates` | `hr/organization/certificate-templates/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr/organization/departments` | `hr/organization/departments/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Employee Directory | `/hr/employees` | `app/hr/[module].tsx (HrEmployeesPanel)` |
| HR | `/hr/organization/designations` | `hr/organization/designations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Employee Directory | `/hr/employees` | `app/hr/[module].tsx (HrEmployeesPanel)` |
| HR | `/hr/organization/document-types` | `hr/organization/document-types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr/organization/holidays` | `hr/organization/holidays/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr/organization/manager-changes` | `hr/organization/manager-changes/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr/organization` | `hr/organization/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/organization/structure` | `hr/organization/structure/page.tsx` | `NATIVE_MOBILE_SCREEN` | Organization Org Chart | `/hr/organization/org-chart` | `app/hr/organization/org-chart.tsx` |
| HR | `/hr/organization/suggestions` | `hr/organization/suggestions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Organization & Notices | `/hr/organization` | `app/hr/[module].tsx (HrOrganizationPanel)` |
| HR | `/hr` | `hr/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/payroll/accounting-sync` | `hr/payroll/accounting-sync/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Accounting Sync | `/hr/payroll/accounting` | `app/hr/payroll/accounting.tsx` |
| HR | `/hr/payroll/approvals` | `hr/payroll/approvals/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Approvals | `/hr/payroll/approvals` | `app/hr/payroll/approvals.tsx` |
| HR | `/hr/payroll/autopilot` | `hr/payroll/autopilot/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Autopilot | `/hr/payroll/autopilot` | `app/hr/payroll/autopilot.tsx` |
| HR | `/hr/payroll/bank-accounts` | `hr/payroll/bank-accounts/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Treasury & Banks | `/hr/payroll/treasury` | `app/hr/payroll/treasury.tsx` |
| HR | `/hr/payroll/bank-accounts/top-up` | `hr/payroll/bank-accounts/top-up/page.tsx` | `MOBILE_MODAL_OR_DRAWER` | Bank Top-Up Sheet | `/sheets/bank-top-up` | `app/sheets/bank-top-up.tsx` |
| HR | `/hr/payroll/billing` | `hr/payroll/billing/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Billing & Treasury | `/hr/payroll/treasury` | `app/hr/payroll/treasury.tsx` |
| HR | `/hr/payroll/calendar` | `hr/payroll/calendar/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Calendar | `/hr/payroll/calendar` | `app/hr/payroll/calendar.tsx` |
| HR | `/hr/payroll/command-hub` | `hr/payroll/command-hub/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Payroll Command Hub | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/compensation` | `hr/payroll/compensation/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Compensation Planning & Cycles | `/hr/compensation` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/payroll/components` | `hr/payroll/components/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Salary Components | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/components/shift-rules` | `hr/payroll/components/shift-rules/page.tsx` | `NATIVE_MOBILE_SCREEN` | Shift Pay Rules | `/hr/payroll/shift-rules` | `app/hr/payroll/shift-rules.tsx` |
| HR | `/hr/payroll/contractors` | `hr/payroll/contractors/page.tsx` | `NATIVE_MOBILE_SCREEN` | Contractor Payouts | `/hr/payroll/contractors` | `app/hr/payroll/contractors.tsx` |
| HR | `/hr/payroll/cost-allocation` | `hr/payroll/cost-allocation/page.tsx` | `NATIVE_MOBILE_SCREEN` | Cost Allocation | `/hr/payroll/cost-allocation` | `app/hr/payroll/cost-allocation.tsx` |
| HR | `/hr/payroll/dashboard` | `hr/payroll/dashboard/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Payroll Command Hub | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/disbursements` | `hr/payroll/disbursements/page.tsx` | `NATIVE_MOBILE_SCREEN` | Disbursement Batches | `/hr/payroll/disbursements` | `app/hr/payroll/disbursements/index.tsx` |
| HR | `/hr/payroll/disbursements/routing` | `hr/payroll/disbursements/routing/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payout Routing Rules | `/hr/payroll/disbursements/routing` | `app/hr/payroll/disbursements/routing.tsx` |
| HR | `/hr/payroll/disbursements/[id]/tracking` | `hr/payroll/disbursements/[id]/tracking/page.tsx` | `NATIVE_MOBILE_SCREEN` | Disbursement Tracking | `/hr/payroll/disbursements/[id]` | `app/hr/payroll/disbursements/[id].tsx` |
| HR | `/hr/payroll/employee-salaries` | `hr/payroll/employee-salaries/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Employee Salaries | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/ewa` | `hr/payroll/ewa/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Earned Wage Access | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/final-pay` | `hr/payroll/final-pay/page.tsx` | `NATIVE_MOBILE_SCREEN` | Final Settlement Pay | `/hr/payroll/final-pay` | `app/hr/payroll/final-pay.tsx` |
| HR | `/hr/payroll/forms` | `hr/payroll/forms/page.tsx` | `NATIVE_MOBILE_SCREEN` | Statutory Forms | `/hr/payroll/statutory` | `app/hr/payroll/statutory.tsx` |
| HR | `/hr/payroll/off-cycle` | `hr/payroll/off-cycle/page.tsx` | `NATIVE_MOBILE_SCREEN` | Off-Cycle Payroll | `/hr/payroll/off-cycle` | `app/hr/payroll/off-cycle.tsx` |
| HR | `/hr/payroll` | `hr/payroll/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Module (payroll) | `/hr` | `app/hr/index.tsx` |
| HR | `/hr/payroll/payslips/insights` | `hr/payroll/payslips/insights/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payslip Insights | `/hr/payroll/payslips/insights` | `app/hr/payroll/payslips/insights.tsx` |
| HR | `/hr/payroll/payslips` | `hr/payroll/payslips/page.tsx` | `NATIVE_MOBILE_SCREEN` | HR Payslips Register | `/hr/payroll/payslips` | `app/hr/payroll/payslips/index.tsx` |
| HR | `/hr/payroll/payslips/template` | `hr/payroll/payslips/template/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payslip Template | `/hr/payroll/payslips/template` | `app/hr/payroll/payslips/template.tsx` |
| HR | `/hr/payroll/reimbursements-loans` | `hr/payroll/reimbursements-loans/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Reimbursements & Loans | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/runs` | `hr/payroll/runs/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Runs | `/hr/payroll/runs` | `app/hr/payroll/runs/index.tsx` |
| HR | `/hr/payroll/runs/[id]/bridge` | `hr/payroll/runs/[id]/bridge/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Reconciliation Bridge | `/hr/payroll/runs/[id]/bridge` | `app/hr/payroll/runs/[id]/bridge.tsx` |
| HR | `/hr/payroll/runs/[id]` | `hr/payroll/runs/[id]/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll Run Detail | `/hr/payroll/runs/[id]` | `app/hr/payroll/runs/[id]/index.tsx` |
| HR | `/hr/payroll/salaries` | `hr/payroll/salaries/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/payroll/settings` | `hr/payroll/settings/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/payroll/setup` | `hr/payroll/setup/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/payroll/simulator` | `hr/payroll/simulator/page.tsx` | `NATIVE_MOBILE_SCREEN` | Payroll What-If Simulator | `/hr/payroll/simulator` | `app/hr/payroll/simulator.tsx` |
| HR | `/hr/payroll/statutory-programs` | `hr/payroll/statutory-programs/page.tsx` | `NATIVE_MOBILE_SCREEN` | Statutory Programs | `/hr/payroll/statutory` | `app/hr/payroll/statutory.tsx` |
| HR | `/hr/payroll/statutory-registers` | `hr/payroll/statutory-registers/page.tsx` | `NATIVE_MOBILE_SCREEN` | Statutory Registers | `/hr/payroll/statutory` | `app/hr/payroll/statutory.tsx` |
| HR | `/hr/payroll/structures` | `hr/payroll/structures/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Salary Structures | `/hr/payroll` | `app/hr/[module].tsx (HrPayrollPanel)` |
| HR | `/hr/payroll/tax` | `hr/payroll/tax/page.tsx` | `NATIVE_MOBILE_SCREEN` | Tax & TDS Overview | `/hr/payroll/statutory` | `app/hr/payroll/statutory.tsx` |
| HR | `/hr/payroll/tax/year-end` | `hr/payroll/tax/year-end/page.tsx` | `NATIVE_MOBILE_SCREEN` | Year-End Tax Filing | `/hr/payroll/statutory` | `app/hr/payroll/statutory.tsx` |
| HR | `/hr/payroll/variable-inputs` | `hr/payroll/variable-inputs/page.tsx` | `NATIVE_MOBILE_SCREEN` | Variable Pay Inputs | `/hr/payroll/variable-inputs` | `app/hr/payroll/variable-inputs.tsx` |
| HR | `/hr/performance/appraisals` | `hr/performance/appraisals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/cycles` | `hr/performance/cycles/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/feedback` | `hr/performance/feedback/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/goal-types` | `hr/performance/goal-types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/goals` | `hr/performance/goals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/indicator-categories` | `hr/performance/indicator-categories/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/indicators` | `hr/performance/indicators/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance` | `hr/performance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/pip` | `hr/performance/pip/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/reviews` | `hr/performance/reviews/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/reviews/schedule` | `hr/performance/reviews/schedule/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/reviews/[id]/conduct` | `hr/performance/reviews/[id]/conduct/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/performance/reviews/[id]` | `hr/performance/reviews/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Performance | `/hr/performance` | `app/hr/[module].tsx (HrPerformancePanel)` |
| HR | `/hr/plant-operations` | `hr/plant-operations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Plant Operations | `/hr/plant-ops` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/profile` | `hr/profile/page.tsx` | `MOBILE_MODAL_OR_DRAWER` | My Profile | `/sheets/my-profile` | `app/sheets/my-profile.tsx` |
| HR | `/hr/recruitment/assessments` | `hr/recruitment/assessments/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/campus` | `hr/recruitment/campus/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/candidate-onboarding` | `hr/recruitment/candidate-onboarding/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/candidate-onboarding/[id]` | `hr/recruitment/candidate-onboarding/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/candidate-sources` | `hr/recruitment/candidate-sources/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/candidates` | `hr/recruitment/candidates/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/candidates/[id]` | `hr/recruitment/candidates/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/career` | `hr/recruitment/career/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/recruitment/career-site` | `hr/recruitment/career-site/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/check-items` | `hr/recruitment/check-items/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/dashboard` | `hr/recruitment/dashboard/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/interview-rounds` | `hr/recruitment/interview-rounds/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/interview-types` | `hr/recruitment/interview-types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/interviews` | `hr/recruitment/interviews/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/interviews/[id]` | `hr/recruitment/interviews/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-categories` | `hr/recruitment/job-categories/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-locations` | `hr/recruitment/job-locations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-postings/new` | `hr/recruitment/job-postings/new/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-postings` | `hr/recruitment/job-postings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-postings/[id]/edit` | `hr/recruitment/job-postings/[id]/edit/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-postings/[id]` | `hr/recruitment/job-postings/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/job-types` | `hr/recruitment/job-types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/offer-templates/new` | `hr/recruitment/offer-templates/new/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/recruitment/offer-templates` | `hr/recruitment/offer-templates/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/offer-templates/[id]/edit` | `hr/recruitment/offer-templates/[id]/edit/page.tsx` | `MOBILE_WEB_FALLBACK_REQUIRED` | Desktop Config / Rich Editor (Web Fallback) | `Web Portal Fallback` | `utils/navigation-registry.ts (Web Fallback Descriptor)` |
| HR | `/hr/recruitment/offer-templates/[id]` | `hr/recruitment/offer-templates/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/offers` | `hr/recruitment/offers/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/offers/[id]` | `hr/recruitment/offers/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/onboarding` | `hr/recruitment/onboarding/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/recruitment/onboarding-checklists` | `hr/recruitment/onboarding-checklists/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment` | `hr/recruitment/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/pipeline` | `hr/recruitment/pipeline/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/recruitment/preboarding` | `hr/recruitment/preboarding/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Pre-boarding KYC & BGV | `/hr/preboarding` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/recruitment/referrals` | `hr/recruitment/referrals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/hr/reports/attendance` | `hr/reports/attendance/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/reports/attrition` | `hr/reports/attrition/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/reports/custom` | `hr/reports/custom/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/reports/headcount` | `hr/reports/headcount/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/reports/leave` | `hr/reports/leave/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Reports & Analytics | `/hr/reports` | `app/hr/[module].tsx (HrReportsPanel)` |
| HR | `/hr/reports/payroll` | `hr/reports/payroll/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/reports/performance` | `hr/reports/performance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Reports & Analytics | `/hr/reports` | `app/hr/[module].tsx (HrReportsPanel)` |
| HR | `/hr/reports/recruitment` | `hr/reports/recruitment/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Reports & Analytics | `/hr/reports` | `app/hr/[module].tsx (HrReportsPanel)` |
| HR | `/hr/reports/statutory` | `hr/reports/statutory/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/reports/training` | `hr/reports/training/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/requests/profile-changes` | `hr/requests/profile-changes/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Approvals -> Profile Changes | `/hr/approvals` | `app/hr/[module].tsx (HrApprovalsPanel)` |
| HR | `/hr/settings/hr-policies` | `hr/settings/hr-policies/page.tsx` | `NATIVE_MOBILE_SCREEN` | HR Roles & Permissions / Settings | `/hr/settings/roles` | `app/hr/settings/roles.tsx` |
| HR | `/hr/settings` | `hr/settings/page.tsx` | `NATIVE_MOBILE_SCREEN` | HR Roles & Permissions / Settings | `/hr/settings/roles` | `app/hr/settings/roles.tsx` |
| HR | `/hr/settings/reminders` | `hr/settings/reminders/page.tsx` | `NATIVE_MOBILE_SCREEN` | HR Roles & Permissions / Settings | `/hr/settings/roles` | `app/hr/settings/roles.tsx` |
| HR | `/hr/talent/succession-skills` | `hr/talent/succession-skills/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Succession & Skills Matrix | `/hr/succession-skills` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/todo/gantt` | `hr/todo/gantt/page.tsx` | `SHARED_REUSABLE_SCREEN` | Tasks & Timeline View | `/apps/tasks` | `app/apps/tasks.tsx` |
| HR | `/hr/todo` | `hr/todo/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Tasks & To-do | `/apps/todo` | `app/apps/todo.tsx` |
| HR | `/hr/training/certifications` | `hr/training/certifications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/employee-trainings/dashboard` | `hr/training/employee-trainings/dashboard/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/employee-trainings` | `hr/training/employee-trainings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/employee-trainings/[id]` | `hr/training/employee-trainings/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training` | `hr/training/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/programs` | `hr/training/programs/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/programs/[id]` | `hr/training/programs/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/sessions` | `hr/training/sessions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/sessions/[id]` | `hr/training/sessions/[id]/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/training/trainings` | `hr/training/trainings/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| HR | `/hr/training/types` | `hr/training/types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Training & LMS | `/hr/training` | `app/hr/[module].tsx (HrTrainingPanel)` |
| HR | `/hr/workforce-planning` | `hr/workforce-planning/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Workforce Planning | `/hr/workforce-planning` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hr/zoom-meetings` | `hr/zoom-meetings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Zoom Meetings | `/hr/meetings` | `components/hr/enterprise-addon-panels.tsx` |
| HR | `/hrm-dashboard` | `hrm-dashboard/page.tsx` | `NATIVE_MOBILE_SCREEN` | HR Dashboard & Command Hub | `/(tabs)/home | /hr` | `app/(tabs)/home/index.tsx & app/hr/index.tsx` |
| HR | `/milestones` | `milestones/page.tsx` | `SHARED_REUSABLE_SCREEN` | Projects & Delivery Hub | `/apps/projects` | `app/apps/projects.tsx` |
| HR | `/project-report` | `project-report/page.tsx` | `SHARED_REUSABLE_SCREEN` | Projects & Delivery Hub | `/apps/projects` | `app/apps/projects.tsx` |
| HR | `/projects` | `projects/page.tsx` | `SHARED_REUSABLE_SCREEN` | Projects & Delivery Hub | `/apps/projects` | `app/apps/projects.tsx` |
| HR | `/projects/workload` | `projects/workload/page.tsx` | `SHARED_REUSABLE_SCREEN` | Projects & Delivery Hub | `/apps/projects` | `app/apps/projects.tsx` |
| HR | `/settings/email-accounts` | `settings/email-accounts/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Email Accounts & SMTP | `/apps/mail` | `app/apps/mail.tsx` |
| HR | `/sourcing-campaigns` | `sourcing-campaigns/page.tsx` | `MOBILE_ADAPTED_SCREEN` | HR Recruitment ATS | `/hr/recruitment` | `app/hr/[module].tsx (HrRecruitmentPanel)` |
| HR | `/timesheets` | `timesheets/page.tsx` | `SHARED_REUSABLE_SCREEN` | Timesheets Approvals & Logs | `/hr/timesheets` | `app/hr/timesheets.tsx` |
| Employee | `/email` | `email/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Mail Inbox | `/apps/mail` | `app/apps/mail.tsx` |
| Employee | `/me/account` | `me/account/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| Employee | `/me/approvals` | `me/approvals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Manager & Workflow Approvals | `/ess/manager-hub?tab=approvals` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/assets/dashboard` | `me/assets/dashboard/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS assets | `/ess/assets` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/assets/depreciations` | `me/assets/depreciations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS assets | `/ess/assets` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/assets` | `me/assets/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS assets | `/ess/assets` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/assets/requests` | `me/assets/requests/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS assets | `/ess/assets` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/assets/types` | `me/assets/types/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS assets | `/ess/assets` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/attendance/daily-report` | `me/attendance/daily-report/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance` | `me/attendance/page.tsx` | `NATIVE_MOBILE_SCREEN` | Attendance Check-in & Live Status | `/(tabs)/attendance` | `app/(tabs)/attendance/index.tsx` |
| Employee | `/me/attendance/policies` | `me/attendance/policies/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance/records` | `me/attendance/records/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| Employee | `/me/attendance/regularizations` | `me/attendance/regularizations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance/requests` | `me/attendance/requests/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance/shift-swaps` | `me/attendance/shift-swaps/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Shift Swaps & Requests | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance/shifts` | `me/attendance/shifts/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance/smart` | `me/attendance/smart/page.tsx` | `NATIVE_MOBILE_SCREEN` | Smart Selfie & Field Visits | `/ess/smart-punch` | `components/ess/smart-punch-panel.tsx` |
| Employee | `/me/attendance/timesheet` | `me/attendance/timesheet/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/attendance/wfh` | `me/attendance/wfh/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS WFH & OT Requests | `/ess/timesheet` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/awards` | `me/awards/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/benefits` | `me/benefits/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Benefits | `/ess/benefits` | `components/ess/finance-panels.tsx` |
| Employee | `/me/calendar` | `me/calendar/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Calendar | `/apps/calendar` | `app/apps/calendar.tsx` |
| Employee | `/me/career-skills` | `me/career-skills/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Career & Skills Profile | `/ess/career-skills` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/chat/calls` | `me/chat/calls/page.tsx` | `SHARED_REUSABLE_SCREEN` | Call Log & Pre-Call | `/chat` | `app/chat/index.tsx` |
| Employee | `/me/chat/contacts` | `me/chat/contacts/page.tsx` | `SHARED_REUSABLE_SCREEN` | Chat Contacts | `/chat/new-chat` | `app/chat/new-chat.tsx` |
| Employee | `/me/chat/groups` | `me/chat/groups/page.tsx` | `SHARED_REUSABLE_SCREEN` | Group Chats | `/chat/create-group` | `app/chat/create-group.tsx` |
| Employee | `/me/chat` | `me/chat/page.tsx` | `SHARED_REUSABLE_SCREEN` | Team Chat Inbox | `/chat` | `app/chat/index.tsx` |
| Employee | `/me/dashboard` | `me/dashboard/page.tsx` | `NATIVE_MOBILE_SCREEN` | Employee Home Dashboard | `/(tabs)/home` | `app/(tabs)/home/index.tsx` |
| Employee | `/me/documents/acknowledgements` | `me/documents/acknowledgements/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS documents | `/ess/documents` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/documents/contracts` | `me/documents/contracts/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS documents | `/ess/documents` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/documents` | `me/documents/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS documents | `/ess/documents` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/documents/requests` | `me/documents/requests/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS documents | `/ess/documents` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/employees` | `me/employees/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS people | `/ess/people` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/engagement` | `me/engagement/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Engagement Suite (Wall, Polls, Surveys, Rewards) | `/ess/engagement` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/feedback` | `me/feedback/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS feedback | `/ess/feedback` | `components/ess/ess-parity-panels.tsx` |
| Employee | `/me/files` | `me/files/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS files | `/ess/files` | `components/ess/ess-parity-panels.tsx` |
| Employee | `/me/helpdesk` | `me/helpdesk/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS support | `/ess/support` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/leave/applications` | `me/leave/applications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Leave & Comp-Off | `/ess/leave` | `components/ess/workforce-panels.tsx (EssLeavePanel)` |
| Employee | `/me/leave/balance` | `me/leave/balance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Leave & Comp-Off | `/ess/leave` | `components/ess/workforce-panels.tsx (EssLeavePanel)` |
| Employee | `/me/leave/encashment-compoff` | `me/leave/encashment-compoff/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Leave & Comp-Off | `/ess/leave` | `components/ess/workforce-panels.tsx (EssLeavePanel)` |
| Employee | `/me/leave` | `me/leave/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Leave & Comp-Off | `/ess/leave` | `components/ess/workforce-panels.tsx (EssLeavePanel)` |
| Employee | `/me/leave/policies` | `me/leave/policies/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Leave & Comp-Off | `/ess/leave` | `components/ess/workforce-panels.tsx (EssLeavePanel)` |
| Employee | `/me/leave/team-calendar` | `me/leave/team-calendar/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Timesheet & Leave | `/ess/leave` | `components/ess/workforce-panels.tsx` |
| Employee | `/me/lifecycle/awards` | `me/lifecycle/awards/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/complaints` | `me/lifecycle/complaints/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/exit` | `me/lifecycle/exit/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle` | `me/lifecycle/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/promotions` | `me/lifecycle/promotions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/resignation` | `me/lifecycle/resignation/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/terminations` | `me/lifecycle/terminations/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| Employee | `/me/lifecycle/transfers` | `me/lifecycle/transfers/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/trips` | `me/lifecycle/trips/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/lifecycle/warnings` | `me/lifecycle/warnings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Lifecycle | `/ess/lifecycle` | `components/ess/growth-panels.tsx` |
| Employee | `/me/meetings/action-items` | `me/meetings/action-items/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS meetings | `/ess/meetings` | `components/ess/ess-parity-panels.tsx` |
| Employee | `/me/meetings` | `me/meetings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS meetings | `/ess/meetings` | `components/ess/ess-parity-panels.tsx` |
| Employee | `/me/notes` | `me/notes/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS notes | `/ess/notes` | `components/ess/ess-parity-panels.tsx` |
| Employee | `/me/notifications` | `me/notifications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Notifications Center | `/ess/notifications` | `components/notifications/reanimated-notifications-center.tsx` |
| Employee | `/me/notifications/reminders` | `me/notifications/reminders/page.tsx` | `NATIVE_MOBILE_SCREEN` | Alerts & Reminders | `/apps/reminders` | `app/apps/reminders.tsx` |
| Employee | `/me/organization/announcements` | `me/organization/announcements/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS people | `/ess/people` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/organization/holidays` | `me/organization/holidays/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS people | `/ess/people` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/organization/structure` | `me/organization/structure/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS people | `/ess/people` | `components/ess/workspace-panels.tsx` |
| Employee | `/me` | `me/page.tsx` | `NOT_APPLICABLE_WITH_JUSTIFICATION` | Redirect Alias (Web Compat) | `N/A` | `N/A` |
| Employee | `/me/payroll/ewa` | `me/payroll/ewa/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Earned Wage Access (EWA) | `/ess/ewa` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll` | `me/payroll/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Payroll & Tax | `/ess/payroll` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll/payslips` | `me/payroll/payslips/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Payroll & Tax | `/ess/payroll` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll/reimbursements-loans` | `me/payroll/reimbursements-loans/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Expenses & Loans | `/ess/expenses` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll/revisions` | `me/payroll/revisions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Salary Revisions & Letter E-Sign | `/ess/payroll` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll/salary` | `me/payroll/salary/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Payroll & Tax | `/ess/payroll` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll/statutory-forms` | `me/payroll/statutory-forms/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Payroll & Tax | `/ess/payroll` | `components/ess/finance-panels.tsx` |
| Employee | `/me/payroll/tax` | `me/payroll/tax/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Payroll & Tax | `/ess/payroll` | `components/ess/finance-panels.tsx` |
| Employee | `/me/performance/appraisals` | `me/performance/appraisals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Performance | `/ess/performance` | `components/ess/growth-panels.tsx` |
| Employee | `/me/performance/cycles` | `me/performance/cycles/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Performance | `/ess/performance` | `components/ess/growth-panels.tsx` |
| Employee | `/me/performance/goals` | `me/performance/goals/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Performance | `/ess/performance` | `components/ess/growth-panels.tsx` |
| Employee | `/me/performance/indicators` | `me/performance/indicators/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Performance | `/ess/performance` | `components/ess/growth-panels.tsx` |
| Employee | `/me/performance` | `me/performance/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Performance | `/ess/performance` | `components/ess/growth-panels.tsx` |
| Employee | `/me/performance/reviews` | `me/performance/reviews/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Performance | `/ess/performance` | `components/ess/growth-panels.tsx` |
| Employee | `/me/permissions` | `me/permissions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | My Access & Effective Permissions | `/ess/permissions` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/posh` | `me/posh/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS support | `/ess/support` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/profile/change-requests` | `me/profile/change-requests/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS profile-requests | `/ess/profile-requests` | `components/ess/workspace-panels.tsx` |
| Employee | `/me/profile` | `me/profile/page.tsx` | `MOBILE_MODAL_OR_DRAWER` | My Profile & Bank | `/sheets/my-profile` | `app/sheets/my-profile.tsx` |
| Employee | `/me/projects` | `me/projects/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Employee Home / Explore | `/(tabs)/apps` | `app/(tabs)/apps/index.tsx` |
| Employee | `/me/projects/settings/notifications` | `me/projects/settings/notifications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Employee Home / Explore | `/(tabs)/apps` | `app/(tabs)/apps/index.tsx` |
| Employee | `/me/recruitment/assessments` | `me/recruitment/assessments/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment/career` | `me/recruitment/career/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment/interview-rounds` | `me/recruitment/interview-rounds/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment/interviews` | `me/recruitment/interviews/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment/job-locations` | `me/recruitment/job-locations/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment/job-postings` | `me/recruitment/job-postings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment/onboarding` | `me/recruitment/onboarding/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/recruitment` | `me/recruitment/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Recruitment | `/ess/recruitment` | `components/ess/growth-panels.tsx` |
| Employee | `/me/report-bug` | `me/report-bug/page.tsx` | `MOBILE_MODAL_OR_DRAWER` | Report Bug Sheet | `/sheets/bug-report` | `app/sheets/bug-report.tsx` |
| Employee | `/me/settings` | `me/settings/page.tsx` | `NATIVE_MOBILE_SCREEN` | Profile & App Settings | `/(tabs)/profile` | `app/(tabs)/profile/index.tsx` |
| Employee | `/me/team/hub` | `me/team/hub/page.tsx` | `MOBILE_ADAPTED_SCREEN` | Manager Hub & Direct Reports | `/ess/manager-hub` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/team` | `me/team/page.tsx` | `MOBILE_ADAPTED_SCREEN` | My Team Roster | `/ess/manager-hub?tab=team` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/todo/gantt` | `me/todo/gantt/page.tsx` | `SHARED_REUSABLE_SCREEN` | Tasks & Timeline View | `/apps/tasks` | `app/apps/tasks.tsx` |
| Employee | `/me/todo` | `me/todo/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Tasks & To-do | `/apps/todo` | `app/apps/todo.tsx` |
| Employee | `/me/training/certifications` | `me/training/certifications/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Training | `/ess/training` | `components/ess/growth-panels.tsx` |
| Employee | `/me/training` | `me/training/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Training | `/ess/training` | `components/ess/growth-panels.tsx` |
| Employee | `/me/training/programs` | `me/training/programs/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Training | `/ess/training` | `components/ess/growth-panels.tsx` |
| Employee | `/me/training/sessions` | `me/training/sessions/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Training | `/ess/training` | `components/ess/growth-panels.tsx` |
| Employee | `/me/training/trainings` | `me/training/trainings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS Training | `/ess/training` | `components/ess/growth-panels.tsx` |
| Employee | `/me/whatsapp-assistant` | `me/whatsapp-assistant/page.tsx` | `MOBILE_ADAPTED_SCREEN` | WhatsApp ESS Assistant | `/ess/whatsapp-assistant` | `components/ess/manager-and-parity-panels.tsx` |
| Employee | `/me/zoom-meetings` | `me/zoom-meetings/page.tsx` | `MOBILE_ADAPTED_SCREEN` | ESS meetings | `/ess/meetings` | `components/ess/ess-parity-panels.tsx` |
| Employee | `/meeting-hub` | `meeting-hub/page.tsx` | `SHARED_REUSABLE_SCREEN` | Meetings & Video Hub | `/ess/meetings` | `app/ess/[module].tsx (EssMeetingsPanel)` |
| Employee | `/settings/email-accounts` | `settings/email-accounts/page.tsx` | `SHARED_REUSABLE_SCREEN` | Common App: Email Accounts & SMTP | `/apps/mail` | `app/apps/mail.tsx` |
| Employee | `/timesheets` | `timesheets/page.tsx` | `SHARED_REUSABLE_SCREEN` | Timesheets Approvals & Logs | `/hr/timesheets` | `app/hr/timesheets.tsx` |
