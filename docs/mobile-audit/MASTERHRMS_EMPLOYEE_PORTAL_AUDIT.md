# MASTERHRMS — Employee & Manager Portal Forensic Audit

**Audit Date:** 2026-12-14  
**Source Scope:** `CMS/src/nav/employee-sidebar.ts`, `CMS/src/components/dreams-sidebar.tsx` (`MANAGER ONLY`), `CMS/src/nav/common-apps.ts`, `CMS/src/app/(workspace)/me/**`, and shared workspace routes.

## 1. Executive Summary
- **Employee Sidebar Sections:** 6 sections + shared Section 2 `APPS` + conditional `MANAGER ONLY` section (5 items).
- **Employee Menu Counts:** 32 top-level menu items, 67 submenus (87 ESS leaf entries + 9 Common App children + 5 Manager entries).
- **Verified App Router Page Files:** **106** total Employee/Manager-accessible page files (102 strict `/me/*` files + 4 shared workspace routes).
- **Role Boundary Security Check:** Standard `Employee` role receives self-service routes (`/me/*`). Dynamic `MANAGER ONLY` section (`/me/team/hub`, `/me/team`, `/me/approvals`, `/me/projects`, `/timesheets`) appears ONLY when manager scope or direct reports exist. **Finding:** Mobile currently hides `hr` hub from pure `manager` roles and lacks a dedicated `EssManagerHubPanel` for `/me/team/hub`, `/me/team`, and `/me/approvals`.

## 2. Complete Employee Route Audit (106 Routes)
| # | Web Route | Menu / Parent | Wrapper | Classification | Target Mobile Route | Status |
|---|---|---|:---:|---|---|---|
| 1 | `/email` | APPS -> Mail | No | `PENDING_IMPLEMENTATION` | `/apps/mail` | PENDING |
| 2 | `/me/account` | My Files & Account -> My Profile & Account | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 3 | `/me/approvals` | Overview -> My Approvals | No | `PENDING_IMPLEMENTATION` | `/ess/manager-hub` | PENDING |
| 4 | `/me/assets/dashboard` | My Pay & Assets -> My Assets | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 5 | `/me/assets/depreciations` | My Pay & Assets -> My Assets | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 6 | `/me/assets` | My Pay & Assets -> My Assets | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 7 | `/me/assets/requests` | My Pay & Assets -> My Assets | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 8 | `/me/assets/types` | My Pay & Assets -> My Assets | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 9 | `/me/attendance/daily-report` | My Work & Time -> My Attendance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 10 | `/me/attendance` | Contextual / Unlinked | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/attendance` | IMPLEMENTED |
| 11 | `/me/attendance/policies` | My Work & Time -> My Attendance | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 12 | `/me/attendance/records` | My Work & Time -> My Attendance | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 13 | `/me/attendance/regularizations` | My Work & Time -> My Attendance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 14 | `/me/attendance/requests` | My Work & Time -> My Attendance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 15 | `/me/attendance/shift-swaps` | My Work & Time -> My Attendance | No | `PENDING_IMPLEMENTATION` | `/ess/timesheet` | PENDING |
| 16 | `/me/attendance/shifts` | My Work & Time -> My Attendance | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 17 | `/me/attendance/smart` | My Work & Time -> My Attendance | No | `NATIVE_MOBILE_SCREEN` | `/ess/smart-punch` | IMPLEMENTED |
| 18 | `/me/attendance/timesheet` | My Work & Time -> My Attendance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 19 | `/me/attendance/wfh` | My Work & Time -> My Attendance | No | `PENDING_IMPLEMENTATION` | `/ess/timesheet` | PENDING |
| 20 | `/me/awards` | My Career & Growth -> My Career Journey | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 21 | `/me/benefits` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/benefits` | IMPLEMENTED |
| 22 | `/me/calendar` | APPS -> Calendar | No | `SHARED_REUSABLE_SCREEN` | `/apps/calendar` | IMPLEMENTED |
| 23 | `/me/career-skills` | My Career & Growth -> My Performance | No | `PENDING_IMPLEMENTATION` | `/ess/career-skills` | PENDING |
| 24 | `/me/chat/calls` | APPS -> Chat | No | `SHARED_REUSABLE_SCREEN` | `/chat` | IMPLEMENTED |
| 25 | `/me/chat/contacts` | APPS -> Chat | No | `SHARED_REUSABLE_SCREEN` | `/chat/new-chat` | IMPLEMENTED |
| 26 | `/me/chat/groups` | APPS -> Chat | No | `SHARED_REUSABLE_SCREEN` | `/chat/create-group` | IMPLEMENTED |
| 27 | `/me/chat` | APPS -> Chat | No | `SHARED_REUSABLE_SCREEN` | `/chat` | IMPLEMENTED |
| 28 | `/me/dashboard` | Overview -> My Dashboard | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/home` | IMPLEMENTED |
| 29 | `/me/documents/acknowledgements` | My Communication & Docs -> My Documents | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 30 | `/me/documents/contracts` | My Communication & Docs -> My Documents | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 31 | `/me/documents` | My Communication & Docs -> My Documents | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 32 | `/me/documents/requests` | My Communication & Docs -> My Documents | No | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 33 | `/me/employees` | My Work & Time -> Colleague Directory | No | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 34 | `/me/engagement` | My Communication & Docs -> Social Wall & Kudos | No | `PENDING_IMPLEMENTATION` | `/ess/engagement` | PENDING |
| 35 | `/me/feedback` | Overview -> My Feedback & Suggestions | No | `MOBILE_ADAPTED_SCREEN` | `/ess/feedback` | IMPLEMENTED |
| 36 | `/me/files` | My Files & Account -> My Files | No | `MOBILE_ADAPTED_SCREEN` | `/ess/files` | IMPLEMENTED |
| 37 | `/me/helpdesk` | My Communication & Docs -> My Support Tickets | No | `MOBILE_ADAPTED_SCREEN` | `/ess/support` | IMPLEMENTED |
| 38 | `/me/leave/applications` | My Work & Time -> My Leave | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 39 | `/me/leave/balance` | My Work & Time -> My Leave | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 40 | `/me/leave/encashment-compoff` | My Work & Time -> My Leave | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 41 | `/me/leave` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 42 | `/me/leave/policies` | My Work & Time -> My Leave | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 43 | `/me/leave/team-calendar` | My Work & Time -> My Leave | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 44 | `/me/lifecycle/awards` | My Career & Growth -> My Career Journey | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 45 | `/me/lifecycle/complaints` | My Career & Growth -> My Career Journey | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 46 | `/me/lifecycle/exit` | My Career & Growth -> My Career Journey | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 47 | `/me/lifecycle` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 48 | `/me/lifecycle/promotions` | My Career & Growth -> My Career Journey | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 49 | `/me/lifecycle/resignation` | My Career & Growth -> My Career Journey | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 50 | `/me/lifecycle/terminations` | Contextual / Unlinked | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 51 | `/me/lifecycle/transfers` | My Career & Growth -> My Career Journey | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 52 | `/me/lifecycle/trips` | My Career & Growth -> My Career Journey | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 53 | `/me/lifecycle/warnings` | My Career & Growth -> My Career Journey | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 54 | `/me/meetings/action-items` | My Communication & Docs -> My Meetings | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 55 | `/me/meetings` | My Communication & Docs -> My Meetings | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 56 | `/me/notes` | Overview -> My Notes | No | `MOBILE_ADAPTED_SCREEN` | `/ess/notes` | IMPLEMENTED |
| 57 | `/me/notifications` | Overview -> My Notifications | No | `MOBILE_ADAPTED_SCREEN` | `/ess/notifications` | IMPLEMENTED |
| 58 | `/me/notifications/reminders` | Overview -> My Reminders | No | `NATIVE_MOBILE_SCREEN` | `/apps/reminders` | IMPLEMENTED |
| 59 | `/me/organization/announcements` | My Work & Time -> Company & Holidays | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 60 | `/me/organization/holidays` | My Work & Time -> Company & Holidays | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 61 | `/me/organization/structure` | My Work & Time -> Company & Holidays | No | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 62 | `/me` | Contextual / Unlinked | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 63 | `/me/payroll/ewa` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/ewa` | IMPLEMENTED |
| 64 | `/me/payroll` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 65 | `/me/payroll/payslips` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 66 | `/me/payroll/reimbursements-loans` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/expenses` | IMPLEMENTED |
| 67 | `/me/payroll/revisions` | My Pay & Assets -> My Pay & Tax | No | `PENDING_IMPLEMENTATION` | `/ess/payroll` | PENDING |
| 68 | `/me/payroll/salary` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 69 | `/me/payroll/statutory-forms` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 70 | `/me/payroll/tax` | My Pay & Assets -> My Pay & Tax | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 71 | `/me/performance/appraisals` | My Career & Growth -> My Performance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 72 | `/me/performance/cycles` | My Career & Growth -> My Performance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 73 | `/me/performance/goals` | My Career & Growth -> My Performance | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 74 | `/me/performance/indicators` | My Career & Growth -> My Performance | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 75 | `/me/performance` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 76 | `/me/performance/reviews` | My Career & Growth -> My Performance | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 77 | `/me/permissions` | My Files & Account -> Device & Browser Permissions | No | `PENDING_IMPLEMENTATION` | `/ess/permissions` | PENDING |
| 78 | `/me/posh` | My Communication & Docs -> Safe Workplace (POSH) | No | `MOBILE_ADAPTED_SCREEN` | `/ess/support` | IMPLEMENTED |
| 79 | `/me/profile/change-requests` | Overview -> My Profile Requests | No | `MOBILE_ADAPTED_SCREEN` | `/ess/profile-requests` | IMPLEMENTED |
| 80 | `/me/profile` | My Files & Account -> My Profile Card | No | `MOBILE_MODAL_OR_DRAWER` | `/sheets/my-profile` | IMPLEMENTED |
| 81 | `/me/projects` | Overview -> My Projects | No | `MOBILE_ADAPTED_SCREEN` | `/(tabs)/apps` | IMPLEMENTED |
| 82 | `/me/projects/settings/notifications` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/(tabs)/apps` | IMPLEMENTED |
| 83 | `/me/recruitment/assessments` | My Career & Growth -> Internal Careers & Referrals | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 84 | `/me/recruitment/career` | My Career & Growth -> Internal Careers & Referrals | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 85 | `/me/recruitment/interview-rounds` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 86 | `/me/recruitment/interviews` | My Career & Growth -> Internal Careers & Referrals | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 87 | `/me/recruitment/job-locations` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 88 | `/me/recruitment/job-postings` | My Career & Growth -> Internal Careers & Referrals | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 89 | `/me/recruitment/onboarding` | My Career & Growth -> Internal Careers & Referrals | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 90 | `/me/recruitment` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 91 | `/me/report-bug` | My Files & Account -> Report a Bug | No | `MOBILE_MODAL_OR_DRAWER` | `/sheets/bug-report` | IMPLEMENTED |
| 92 | `/me/settings` | My Files & Account -> My Preferences | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/profile` | IMPLEMENTED |
| 93 | `/me/team/hub` | Overview -> Team Manager Hub | No | `PENDING_IMPLEMENTATION` | `/ess/manager-hub` | PENDING |
| 94 | `/me/team` | Contextual / Unlinked | No | `PENDING_IMPLEMENTATION` | `/ess/manager-hub` | PENDING |
| 95 | `/me/todo/gantt` | APPS -> Tasks & To-do | No | `SHARED_REUSABLE_SCREEN` | `/apps/tasks` | IMPLEMENTED |
| 96 | `/me/todo` | APPS -> Tasks & To-do | No | `SHARED_REUSABLE_SCREEN` | `/apps/todo` | IMPLEMENTED |
| 97 | `/me/training/certifications` | My Career & Growth -> My Learning & Training | No | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 98 | `/me/training` | Contextual / Unlinked | No | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 99 | `/me/training/programs` | My Career & Growth -> My Learning & Training | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 100 | `/me/training/sessions` | My Career & Growth -> My Learning & Training | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 101 | `/me/training/trainings` | My Career & Growth -> My Learning & Training | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 102 | `/me/whatsapp-assistant` | My Communication & Docs -> WhatsApp HR Assistant | No | `PENDING_IMPLEMENTATION` | `/ess/whatsapp-assistant` | PENDING |
| 103 | `/me/zoom-meetings` | My Communication & Docs -> My Video Meetings | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 104 | `/meeting-hub` | My Communication & Docs -> My Meetings | No | `SHARED_REUSABLE_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 105 | `/settings/email-accounts` | APPS -> Mail | No | `PENDING_IMPLEMENTATION` | `/apps/mail` | PENDING |
| 106 | `/timesheets` | Contextual / Unlinked | No | `SHARED_REUSABLE_SCREEN` | `/hr/timesheets` | IMPLEMENTED |
## 3. Complete HR Route Audit (106 Routes)
| # | Web Route | Menu / Parent | Dynamic | Wrapper | Classification | Target Mobile Route | Status |
|---|---|---|:---:|:---:|---|---|---|
| 1 | `/email` | APPS -> Mail | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/mail` | IMPLEMENTED |
| 2 | `/me/account` | My Files & Account -> My Profile & Account | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 3 | `/me/approvals` | Overview -> My Approvals | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/manager-hub?tab=approvals` | IMPLEMENTED |
| 4 | `/me/assets/dashboard` | My Pay & Assets -> My Assets | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 5 | `/me/assets/depreciations` | My Pay & Assets -> My Assets | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 6 | `/me/assets` | My Pay & Assets -> My Assets | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 7 | `/me/assets/requests` | My Pay & Assets -> My Assets | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 8 | `/me/assets/types` | My Pay & Assets -> My Assets | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/assets` | IMPLEMENTED |
| 9 | `/me/attendance/daily-report` | My Work & Time -> My Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 10 | `/me/attendance` | Contextual / Unlinked | No | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/attendance` | IMPLEMENTED |
| 11 | `/me/attendance/policies` | My Work & Time -> My Attendance | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 12 | `/me/attendance/records` | My Work & Time -> My Attendance | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 13 | `/me/attendance/regularizations` | My Work & Time -> My Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 14 | `/me/attendance/requests` | My Work & Time -> My Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 15 | `/me/attendance/shift-swaps` | My Work & Time -> My Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 16 | `/me/attendance/shifts` | My Work & Time -> My Attendance | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 17 | `/me/attendance/smart` | My Work & Time -> My Attendance | No | No | `NATIVE_MOBILE_SCREEN` | `/ess/smart-punch` | IMPLEMENTED |
| 18 | `/me/attendance/timesheet` | My Work & Time -> My Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 19 | `/me/attendance/wfh` | My Work & Time -> My Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/timesheet` | IMPLEMENTED |
| 20 | `/me/awards` | My Career & Growth -> My Career Journey | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 21 | `/me/benefits` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/benefits` | IMPLEMENTED |
| 22 | `/me/calendar` | APPS -> Calendar | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/calendar` | IMPLEMENTED |
| 23 | `/me/career-skills` | My Career & Growth -> My Performance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/career-skills` | IMPLEMENTED |
| 24 | `/me/chat/calls` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat` | IMPLEMENTED |
| 25 | `/me/chat/contacts` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat/new-chat` | IMPLEMENTED |
| 26 | `/me/chat/groups` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat/create-group` | IMPLEMENTED |
| 27 | `/me/chat` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat` | IMPLEMENTED |
| 28 | `/me/dashboard` | Overview -> My Dashboard | No | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/home` | IMPLEMENTED |
| 29 | `/me/documents/acknowledgements` | My Communication & Docs -> My Documents | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 30 | `/me/documents/contracts` | My Communication & Docs -> My Documents | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 31 | `/me/documents` | My Communication & Docs -> My Documents | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 32 | `/me/documents/requests` | My Communication & Docs -> My Documents | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/documents` | IMPLEMENTED |
| 33 | `/me/employees` | My Work & Time -> Colleague Directory | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 34 | `/me/engagement` | My Communication & Docs -> Social Wall & Kudos | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/engagement` | IMPLEMENTED |
| 35 | `/me/feedback` | Overview -> My Feedback & Suggestions | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/feedback` | IMPLEMENTED |
| 36 | `/me/files` | My Files & Account -> My Files | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/files` | IMPLEMENTED |
| 37 | `/me/helpdesk` | My Communication & Docs -> My Support Tickets | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/support` | IMPLEMENTED |
| 38 | `/me/leave/applications` | My Work & Time -> My Leave | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 39 | `/me/leave/balance` | My Work & Time -> My Leave | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 40 | `/me/leave/encashment-compoff` | My Work & Time -> My Leave | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 41 | `/me/leave` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 42 | `/me/leave/policies` | My Work & Time -> My Leave | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 43 | `/me/leave/team-calendar` | My Work & Time -> My Leave | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/leave` | IMPLEMENTED |
| 44 | `/me/lifecycle/awards` | My Career & Growth -> My Career Journey | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 45 | `/me/lifecycle/complaints` | My Career & Growth -> My Career Journey | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 46 | `/me/lifecycle/exit` | My Career & Growth -> My Career Journey | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 47 | `/me/lifecycle` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 48 | `/me/lifecycle/promotions` | My Career & Growth -> My Career Journey | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 49 | `/me/lifecycle/resignation` | My Career & Growth -> My Career Journey | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 50 | `/me/lifecycle/terminations` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 51 | `/me/lifecycle/transfers` | My Career & Growth -> My Career Journey | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 52 | `/me/lifecycle/trips` | My Career & Growth -> My Career Journey | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 53 | `/me/lifecycle/warnings` | My Career & Growth -> My Career Journey | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/lifecycle` | IMPLEMENTED |
| 54 | `/me/meetings/action-items` | My Communication & Docs -> My Meetings | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 55 | `/me/meetings` | My Communication & Docs -> My Meetings | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 56 | `/me/notes` | Overview -> My Notes | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/notes` | IMPLEMENTED |
| 57 | `/me/notifications` | Overview -> My Notifications | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/notifications` | IMPLEMENTED |
| 58 | `/me/notifications/reminders` | Overview -> My Reminders | No | No | `NATIVE_MOBILE_SCREEN` | `/apps/reminders` | IMPLEMENTED |
| 59 | `/me/organization/announcements` | My Work & Time -> Company & Holidays | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 60 | `/me/organization/holidays` | My Work & Time -> Company & Holidays | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 61 | `/me/organization/structure` | My Work & Time -> Company & Holidays | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/people` | IMPLEMENTED |
| 62 | `/me` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 63 | `/me/payroll/ewa` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/ewa` | IMPLEMENTED |
| 64 | `/me/payroll` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 65 | `/me/payroll/payslips` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 66 | `/me/payroll/reimbursements-loans` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/expenses` | IMPLEMENTED |
| 67 | `/me/payroll/revisions` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 68 | `/me/payroll/salary` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 69 | `/me/payroll/statutory-forms` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 70 | `/me/payroll/tax` | My Pay & Assets -> My Pay & Tax | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/payroll` | IMPLEMENTED |
| 71 | `/me/performance/appraisals` | My Career & Growth -> My Performance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 72 | `/me/performance/cycles` | My Career & Growth -> My Performance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 73 | `/me/performance/goals` | My Career & Growth -> My Performance | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 74 | `/me/performance/indicators` | My Career & Growth -> My Performance | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 75 | `/me/performance` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 76 | `/me/performance/reviews` | My Career & Growth -> My Performance | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/performance` | IMPLEMENTED |
| 77 | `/me/permissions` | My Files & Account -> Device & Browser Permissions | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/permissions` | IMPLEMENTED |
| 78 | `/me/posh` | My Communication & Docs -> Safe Workplace (POSH) | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/support` | IMPLEMENTED |
| 79 | `/me/profile/change-requests` | Overview -> My Profile Requests | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/profile-requests` | IMPLEMENTED |
| 80 | `/me/profile` | My Files & Account -> My Profile Card | No | No | `MOBILE_MODAL_OR_DRAWER` | `/sheets/my-profile` | IMPLEMENTED |
| 81 | `/me/projects` | Overview -> My Projects | No | No | `MOBILE_ADAPTED_SCREEN` | `/(tabs)/apps` | IMPLEMENTED |
| 82 | `/me/projects/settings/notifications` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/(tabs)/apps` | IMPLEMENTED |
| 83 | `/me/recruitment/assessments` | My Career & Growth -> Internal Careers & Referrals | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 84 | `/me/recruitment/career` | My Career & Growth -> Internal Careers & Referrals | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 85 | `/me/recruitment/interview-rounds` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 86 | `/me/recruitment/interviews` | My Career & Growth -> Internal Careers & Referrals | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 87 | `/me/recruitment/job-locations` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 88 | `/me/recruitment/job-postings` | My Career & Growth -> Internal Careers & Referrals | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 89 | `/me/recruitment/onboarding` | My Career & Growth -> Internal Careers & Referrals | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 90 | `/me/recruitment` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/recruitment` | IMPLEMENTED |
| 91 | `/me/report-bug` | My Files & Account -> Report a Bug | No | No | `MOBILE_MODAL_OR_DRAWER` | `/sheets/bug-report` | IMPLEMENTED |
| 92 | `/me/settings` | My Files & Account -> My Preferences | No | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/profile` | IMPLEMENTED |
| 93 | `/me/team/hub` | Overview -> Team Manager Hub | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/manager-hub` | IMPLEMENTED |
| 94 | `/me/team` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/manager-hub?tab=team` | IMPLEMENTED |
| 95 | `/me/todo/gantt` | APPS -> Tasks & To-do | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/tasks` | IMPLEMENTED |
| 96 | `/me/todo` | APPS -> Tasks & To-do | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/todo` | IMPLEMENTED |
| 97 | `/me/training/certifications` | My Career & Growth -> My Learning & Training | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 98 | `/me/training` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 99 | `/me/training/programs` | My Career & Growth -> My Learning & Training | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 100 | `/me/training/sessions` | My Career & Growth -> My Learning & Training | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 101 | `/me/training/trainings` | My Career & Growth -> My Learning & Training | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/training` | IMPLEMENTED |
| 102 | `/me/whatsapp-assistant` | My Communication & Docs -> WhatsApp HR Assistant | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/whatsapp-assistant` | IMPLEMENTED |
| 103 | `/me/zoom-meetings` | My Communication & Docs -> My Video Meetings | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 104 | `/meeting-hub` | My Communication & Docs -> My Meetings | No | No | `SHARED_REUSABLE_SCREEN` | `/ess/meetings` | IMPLEMENTED |
| 105 | `/settings/email-accounts` | APPS -> Mail | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/mail` | IMPLEMENTED |
| 106 | `/timesheets` | Contextual / Unlinked | No | No | `SHARED_REUSABLE_SCREEN` | `/hr/timesheets` | IMPLEMENTED |
