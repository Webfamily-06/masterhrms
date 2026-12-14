# MASTERHRMS — HR Portal Forensic Audit

**Audit Date:** 2026-12-14  
**Source Scope:** `CMS/src/nav/hr-sidebar.ts`, `CMS/src/nav/common-apps.ts`, `CMS/src/app/(workspace)/hr/**`, and shared workspace routes linked by HR navigation.

## 1. Executive Summary
- **HR Sidebar Domains:** 8 sections (`01. Overview` through `08. HR & System Settings`) + shared Section 2 `APPS` (`Chat`, `Calendar`, `Tasks & To-do`, `Mail`).
- **HR Sidebar Entries:** 33 top-level menu items, 164 submenus (180 leaf navigation entries + 12 Common App children + 20 `HR_ROUTE_ALIASES`).
- **Verified App Router Page Files:** **232** total HR-accessible page files (222 strict `/hr/*` routes + 10 shared workspace routes linked from HR sidebar/common apps).
- **Historical Drift vs Baseline (`e6e90435`):** Increased from **209** strict `/hr/*` files to **222** `/hr/*` files (+13 new routes including AI Agents, Exit 2.0, Preboarding, Succession & Skills, Workforce Planning, Field Monitoring/Sales Ops, Plant Ops, Enterprise Integrations, Whatsapp Bot, CLRA, POSH Calendar, Attendance Verification, Matrix).

## 2. Complete HR Domain Structure
| Order | Domain | Menu Items | Submenus | Common / Tenant Behavior |
|---|---|---:|---:|---|
| 1 | 01. Overview + APPS | 3 + 4 Apps | 12 Common App links | Shared `CommonAppsNavigation` injected immediately after Overview |
| 2 | 02. Project & Team Delivery | 6 | — | Tagged `tenantSkip: true` on Web (moved/de-duplicated in Tenant Section 3) |
| 3 | 03. Workforce Management | 7 | 42 | Core Attendance, Leave, Field Ops, Smart Attendance, Shifts, Timesheets |
| 4 | 04. Talent & Growth | 6 | 56 | Recruitment ATS, Onboarding/Preboarding, Performance, OKRs, LMS, Exit 2.0 |
| 5 | 05. Finance & Assets | 4 | 31 | Payroll Runs/Disbursements/Autopilot/EWA, Benefits, Assets |
| 6 | 06. Communication & Documents | 4 | 20 | Meetings, Zoom, Document Templates/Contracts, WhatsApp Bot |
| 7 | 07. Reports, Analytics & AI | 3 | 12 | Standard Reports, People Analytics & AI, AI Agent Governance |
| 8 | 08. HR & System Settings | 4 | 10 | Org Structure, Roles, Policies, Reminders, Enterprise Integrations |

## 3. Complete HR Route Audit (232 Routes)
| # | Web Route | Menu / Parent | Dynamic | Wrapper | Classification | Target Mobile Route | Status |
|---|---|---|:---:|:---:|---|---|---|
| 1 | `/calendar` | APPS -> Calendar | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/calendar` | IMPLEMENTED |
| 2 | `/email` | APPS -> Mail | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/mail` | IMPLEMENTED |
| 3 | `/hr/ai-agents` | Reports, Analytics & AI -> AI Agent Governance & Undo | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/ai-agents` | IMPLEMENTED |
| 4 | `/hr/analytics/people-ai` | Reports, Analytics & AI -> People Analytics & AI Copilot | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/people-ai` | IMPLEMENTED |
| 5 | `/hr/approvals` | Overview -> Approvals Center | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/approvals` | IMPLEMENTED |
| 6 | `/hr/assets/depreciation` | Finance & Assets -> Assets Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/assets` | IMPLEMENTED |
| 7 | `/hr/assets` | Finance & Assets -> Assets Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/assets` | IMPLEMENTED |
| 8 | `/hr/assets/requests-maintenance` | Finance & Assets -> Assets Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/assets` | IMPLEMENTED |
| 9 | `/hr/assets/types` | Finance & Assets -> Assets Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/assets` | IMPLEMENTED |
| 10 | `/hr/assets/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/assets` | IMPLEMENTED |
| 11 | `/hr/attendance/daily-reports` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 12 | `/hr/attendance/devices` | Workforce Management -> Attendance | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 13 | `/hr/attendance/kiosk` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 14 | `/hr/attendance/live` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 15 | `/hr/attendance/matrix` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 16 | `/hr/attendance/overtime` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 17 | `/hr/attendance` | Workforce Management -> Attendance | No | Yes | `MOBILE_ADAPTED_SCREEN` | `/hr` | IMPLEMENTED |
| 18 | `/hr/attendance/policies` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 19 | `/hr/attendance/records` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 20 | `/hr/attendance/regularizations` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 21 | `/hr/attendance/shift-swaps` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 22 | `/hr/attendance/shifts` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 23 | `/hr/attendance/smart` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 24 | `/hr/attendance/timesheet` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 25 | `/hr/attendance/timesheets` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/timesheets` | IMPLEMENTED |
| 26 | `/hr/attendance/verification` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 27 | `/hr/attendance/wfh` | Workforce Management -> Attendance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/attendance` | IMPLEMENTED |
| 28 | `/hr/awards` | Talent & Growth -> Engagement & Awards | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 29 | `/hr/benefits` | Finance & Assets -> Benefits & Compliance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/benefits` | IMPLEMENTED |
| 30 | `/hr/calendar` | APPS -> Calendar | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/calendar` | IMPLEMENTED |
| 31 | `/hr/chat/calls` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat` | IMPLEMENTED |
| 32 | `/hr/chat/contacts` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat/new-chat` | IMPLEMENTED |
| 33 | `/hr/chat/groups` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat/create-group` | IMPLEMENTED |
| 34 | `/hr/chat` | APPS -> Chat | No | No | `SHARED_REUSABLE_SCREEN` | `/chat` | IMPLEMENTED |
| 35 | `/hr/communications/whatsapp-bot` | Communication & Documents -> Files & HR Bot | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/whatsapp-bot` | IMPLEMENTED |
| 36 | `/hr/compliance/clra` | Finance & Assets -> Benefits & Compliance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/compliance` | IMPLEMENTED |
| 37 | `/hr/compliance/posh-calendar` | Finance & Assets -> Benefits & Compliance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/compliance` | IMPLEMENTED |
| 38 | `/hr/dashboard` | Overview -> HR Dashboard | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 39 | `/hr/documents/acknowledgements` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 40 | `/hr/documents/categories` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 41 | `/hr/documents/compliance` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 42 | `/hr/documents/contract-templates/create` | Contextual / Unlinked | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 43 | `/hr/documents/contract-templates` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 44 | `/hr/documents/contract-templates/[id]/edit` | Contextual / Unlinked | Yes | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 45 | `/hr/documents/contract-templates/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 46 | `/hr/documents/contract-types` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 47 | `/hr/documents/contracts` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 48 | `/hr/documents/letters` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 49 | `/hr/documents` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 50 | `/hr/documents/templates/create` | Contextual / Unlinked | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 51 | `/hr/documents/templates` | Communication & Documents -> Documents & Contracts | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 52 | `/hr/documents/templates/[id]/edit` | Contextual / Unlinked | Yes | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 53 | `/hr/documents/templates/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 54 | `/hr/employees/import` | Workforce Management -> Employees | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 55 | `/hr/employees/new` | Workforce Management -> Employees | No | No | `MOBILE_MODAL_OR_DRAWER` | `/sheets/add-employee` | IMPLEMENTED |
| 56 | `/hr/employees` | Workforce Management -> Employees | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/employees` | IMPLEMENTED |
| 57 | `/hr/employees/[id]/edit` | Contextual / Unlinked | Yes | No | `NATIVE_MOBILE_SCREEN` | `/hr/employees/[id]` | IMPLEMENTED |
| 58 | `/hr/employees/[id]` | Contextual / Unlinked | Yes | No | `NATIVE_MOBILE_SCREEN` | `/hr/employees/[id]` | IMPLEMENTED |
| 59 | `/hr/engagement` | Talent & Growth -> Engagement & Awards | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/engagement` | IMPLEMENTED |
| 60 | `/hr/field/monitoring` | Workforce Management -> Field Operations | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/field-ops` | IMPLEMENTED |
| 61 | `/hr/field/sales-ops` | Workforce Management -> Field Operations | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/field-ops` | IMPLEMENTED |
| 62 | `/hr/files` | Communication & Documents -> Files & HR Bot | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/documents` | IMPLEMENTED |
| 63 | `/hr/integrations/enterprise` | HR & System Settings -> Enterprise Integrations Hub | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/enterprise-integrations` | IMPLEMENTED |
| 64 | `/hr/leave/applications` | Workforce Management -> Leave Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/leave` | IMPLEMENTED |
| 65 | `/hr/leave/balances` | Workforce Management -> Leave Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/leave` | IMPLEMENTED |
| 66 | `/hr/leave/encashment-compoff` | Workforce Management -> Leave Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/leave` | IMPLEMENTED |
| 67 | `/hr/leave` | Workforce Management -> Leave Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/leave` | IMPLEMENTED |
| 68 | `/hr/leave/policies` | Workforce Management -> Leave Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/leave` | IMPLEMENTED |
| 69 | `/hr/leave/types` | Workforce Management -> Leave Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/leave` | IMPLEMENTED |
| 70 | `/hr/lifecycle/appeals` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 71 | `/hr/lifecycle/complaints` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 72 | `/hr/lifecycle/exit-intelligence` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/exit-intelligence` | IMPLEMENTED |
| 73 | `/hr/lifecycle/exits` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 74 | `/hr/lifecycle/notice-period` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 75 | `/hr/lifecycle` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 76 | `/hr/lifecycle/probation` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 77 | `/hr/lifecycle/promotions` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 78 | `/hr/lifecycle/resignations` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 79 | `/hr/lifecycle/terminations` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 80 | `/hr/lifecycle/transfers` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 81 | `/hr/lifecycle/trips` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 82 | `/hr/lifecycle/trips/[id]/expenses` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 83 | `/hr/lifecycle/warnings` | Talent & Growth -> Employee Lifecycle | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/lifecycle` | IMPLEMENTED |
| 84 | `/hr/meetings/action-items` | Communication & Documents -> Meetings & Video | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr` | IMPLEMENTED |
| 85 | `/hr/meetings` | Communication & Documents -> Meetings & Video | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/meetings` | IMPLEMENTED |
| 86 | `/hr/meetings/rooms` | Communication & Documents -> Meetings & Video | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr` | IMPLEMENTED |
| 87 | `/hr/meetings/types` | Communication & Documents -> Meetings & Video | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr` | IMPLEMENTED |
| 88 | `/hr/meetings/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr` | IMPLEMENTED |
| 89 | `/hr/notifications` | Overview -> Notifications | No | No | `MOBILE_ADAPTED_SCREEN` | `/ess/notifications` | IMPLEMENTED |
| 90 | `/hr/organization/announcements` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 91 | `/hr/organization/award-types` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 92 | `/hr/organization/branches` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/employees` | IMPLEMENTED |
| 93 | `/hr/organization/career-page-seo` | Workforce Management -> Organization Structure | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 94 | `/hr/organization/certificate-branding` | Workforce Management -> Organization Structure | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 95 | `/hr/organization/certificate-designer/[templateId]` | Contextual / Unlinked | Yes | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 96 | `/hr/organization/certificate-templates` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 97 | `/hr/organization/departments` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/employees` | IMPLEMENTED |
| 98 | `/hr/organization/designations` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/employees` | IMPLEMENTED |
| 99 | `/hr/organization/document-types` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 100 | `/hr/organization/holidays` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 101 | `/hr/organization/manager-changes` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 102 | `/hr/organization` | Workforce Management -> Organization Structure | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 103 | `/hr/organization/structure` | Contextual / Unlinked | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/organization/org-chart` | IMPLEMENTED |
| 104 | `/hr/organization/suggestions` | Workforce Management -> Organization Structure | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/organization` | IMPLEMENTED |
| 105 | `/hr` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 106 | `/hr/payroll/accounting-sync` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/accounting` | IMPLEMENTED |
| 107 | `/hr/payroll/approvals` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/approvals` | IMPLEMENTED |
| 108 | `/hr/payroll/autopilot` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/autopilot` | IMPLEMENTED |
| 109 | `/hr/payroll/bank-accounts` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/treasury` | IMPLEMENTED |
| 110 | `/hr/payroll/bank-accounts/top-up` | Contextual / Unlinked | No | No | `MOBILE_MODAL_OR_DRAWER` | `/sheets/bank-top-up` | IMPLEMENTED |
| 111 | `/hr/payroll/billing` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/treasury` | IMPLEMENTED |
| 112 | `/hr/payroll/calendar` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/calendar` | IMPLEMENTED |
| 113 | `/hr/payroll/command-hub` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 114 | `/hr/payroll/compensation` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/compensation` | IMPLEMENTED |
| 115 | `/hr/payroll/components` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 116 | `/hr/payroll/components/shift-rules` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/shift-rules` | IMPLEMENTED |
| 117 | `/hr/payroll/contractors` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/contractors` | IMPLEMENTED |
| 118 | `/hr/payroll/cost-allocation` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/cost-allocation` | IMPLEMENTED |
| 119 | `/hr/payroll/dashboard` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 120 | `/hr/payroll/disbursements` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/disbursements` | IMPLEMENTED |
| 121 | `/hr/payroll/disbursements/routing` | Contextual / Unlinked | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/disbursements/routing` | IMPLEMENTED |
| 122 | `/hr/payroll/disbursements/[id]/tracking` | Contextual / Unlinked | Yes | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/disbursements/[id]` | IMPLEMENTED |
| 123 | `/hr/payroll/employee-salaries` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 124 | `/hr/payroll/ewa` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 125 | `/hr/payroll/final-pay` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/final-pay` | IMPLEMENTED |
| 126 | `/hr/payroll/forms` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/statutory` | IMPLEMENTED |
| 127 | `/hr/payroll/off-cycle` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/off-cycle` | IMPLEMENTED |
| 128 | `/hr/payroll` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr` | IMPLEMENTED |
| 129 | `/hr/payroll/payslips/insights` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/payslips/insights` | IMPLEMENTED |
| 130 | `/hr/payroll/payslips` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/payslips` | IMPLEMENTED |
| 131 | `/hr/payroll/payslips/template` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/payslips/template` | IMPLEMENTED |
| 132 | `/hr/payroll/reimbursements-loans` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 133 | `/hr/payroll/runs` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/runs` | IMPLEMENTED |
| 134 | `/hr/payroll/runs/[id]/bridge` | Contextual / Unlinked | Yes | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/runs/[id]/bridge` | IMPLEMENTED |
| 135 | `/hr/payroll/runs/[id]` | Contextual / Unlinked | Yes | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/runs/[id]` | IMPLEMENTED |
| 136 | `/hr/payroll/salaries` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 137 | `/hr/payroll/settings` | Finance & Assets -> Payroll Management | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 138 | `/hr/payroll/setup` | Finance & Assets -> Payroll Management | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 139 | `/hr/payroll/simulator` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/simulator` | IMPLEMENTED |
| 140 | `/hr/payroll/statutory-programs` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/statutory` | IMPLEMENTED |
| 141 | `/hr/payroll/statutory-registers` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/statutory` | IMPLEMENTED |
| 142 | `/hr/payroll/structures` | Finance & Assets -> Payroll Management | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/payroll` | IMPLEMENTED |
| 143 | `/hr/payroll/tax` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/statutory` | IMPLEMENTED |
| 144 | `/hr/payroll/tax/year-end` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/statutory` | IMPLEMENTED |
| 145 | `/hr/payroll/variable-inputs` | Finance & Assets -> Payroll Management | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/payroll/variable-inputs` | IMPLEMENTED |
| 146 | `/hr/performance/appraisals` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 147 | `/hr/performance/cycles` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 148 | `/hr/performance/feedback` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 149 | `/hr/performance/goal-types` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 150 | `/hr/performance/goals` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 151 | `/hr/performance/indicator-categories` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 152 | `/hr/performance/indicators` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 153 | `/hr/performance` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 154 | `/hr/performance/pip` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 155 | `/hr/performance/reviews` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 156 | `/hr/performance/reviews/schedule` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 157 | `/hr/performance/reviews/[id]/conduct` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 158 | `/hr/performance/reviews/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/performance` | IMPLEMENTED |
| 159 | `/hr/plant-operations` | Finance & Assets -> Benefits & Compliance | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/plant-ops` | IMPLEMENTED |
| 160 | `/hr/profile` | HR & System Settings -> My Profile | No | Yes | `MOBILE_MODAL_OR_DRAWER` | `/sheets/my-profile` | IMPLEMENTED |
| 161 | `/hr/recruitment/assessments` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 162 | `/hr/recruitment/campus` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 163 | `/hr/recruitment/candidate-onboarding` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 164 | `/hr/recruitment/candidate-onboarding/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 165 | `/hr/recruitment/candidate-sources` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 166 | `/hr/recruitment/candidates` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 167 | `/hr/recruitment/candidates/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 168 | `/hr/recruitment/career` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 169 | `/hr/recruitment/career-site` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 170 | `/hr/recruitment/check-items` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 171 | `/hr/recruitment/dashboard` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 172 | `/hr/recruitment/interview-rounds` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 173 | `/hr/recruitment/interview-types` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 174 | `/hr/recruitment/interviews` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 175 | `/hr/recruitment/interviews/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 176 | `/hr/recruitment/job-categories` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 177 | `/hr/recruitment/job-locations` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 178 | `/hr/recruitment/job-postings/new` | Contextual / Unlinked | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 179 | `/hr/recruitment/job-postings` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 180 | `/hr/recruitment/job-postings/[id]/edit` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 181 | `/hr/recruitment/job-postings/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 182 | `/hr/recruitment/job-types` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 183 | `/hr/recruitment/offer-templates/new` | Contextual / Unlinked | No | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 184 | `/hr/recruitment/offer-templates` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 185 | `/hr/recruitment/offer-templates/[id]/edit` | Contextual / Unlinked | Yes | No | `MOBILE_WEB_FALLBACK_REQUIRED` | `Web Portal Fallback` | WEB_FALLBACK |
| 186 | `/hr/recruitment/offer-templates/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 187 | `/hr/recruitment/offers` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 188 | `/hr/recruitment/offers/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 189 | `/hr/recruitment/onboarding` | Talent & Growth -> Recruitment (ATS) | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 190 | `/hr/recruitment/onboarding-checklists` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 191 | `/hr/recruitment` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 192 | `/hr/recruitment/pipeline` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 193 | `/hr/recruitment/preboarding` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/preboarding` | IMPLEMENTED |
| 194 | `/hr/recruitment/referrals` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 195 | `/hr/reports/attendance` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 196 | `/hr/reports/attrition` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 197 | `/hr/reports/custom` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 198 | `/hr/reports/headcount` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 199 | `/hr/reports/leave` | Reports, Analytics & AI -> HR Reports | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/reports` | IMPLEMENTED |
| 200 | `/hr/reports/payroll` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 201 | `/hr/reports/performance` | Reports, Analytics & AI -> HR Reports | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/reports` | IMPLEMENTED |
| 202 | `/hr/reports/recruitment` | Reports, Analytics & AI -> HR Reports | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/reports` | IMPLEMENTED |
| 203 | `/hr/reports/statutory` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 204 | `/hr/reports/training` | Reports, Analytics & AI -> HR Reports | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 205 | `/hr/requests/profile-changes` | Overview -> Profile Change Requests | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/approvals` | IMPLEMENTED |
| 206 | `/hr/settings/hr-policies` | HR & System Settings -> HR Policies | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/settings/roles` | IMPLEMENTED |
| 207 | `/hr/settings` | HR & System Settings -> HR Settings Hub | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/settings/roles` | IMPLEMENTED |
| 208 | `/hr/settings/reminders` | HR & System Settings -> Reminder Automation | No | No | `NATIVE_MOBILE_SCREEN` | `/hr/settings/roles` | IMPLEMENTED |
| 209 | `/hr/talent/succession-skills` | Talent & Growth -> Performance & OKRs | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/succession-skills` | IMPLEMENTED |
| 210 | `/hr/todo/gantt` | APPS -> Tasks & To-do | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/tasks` | IMPLEMENTED |
| 211 | `/hr/todo` | APPS -> Tasks & To-do | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/todo` | IMPLEMENTED |
| 212 | `/hr/training/certifications` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 213 | `/hr/training/employee-trainings/dashboard` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 214 | `/hr/training/employee-trainings` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 215 | `/hr/training/employee-trainings/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 216 | `/hr/training` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 217 | `/hr/training/programs` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 218 | `/hr/training/programs/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 219 | `/hr/training/sessions` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 220 | `/hr/training/sessions/[id]` | Contextual / Unlinked | Yes | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 221 | `/hr/training/trainings` | Contextual / Unlinked | No | Yes | `NOT_APPLICABLE_WITH_JUSTIFICATION` | `N/A` | N/A (Web Alias) |
| 222 | `/hr/training/types` | Talent & Growth -> Training & LMS | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/training` | IMPLEMENTED |
| 223 | `/hr/workforce-planning` | Workforce Management -> Employees | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/workforce-planning` | IMPLEMENTED |
| 224 | `/hr/zoom-meetings` | Communication & Documents -> Meetings & Video | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/meetings` | IMPLEMENTED |
| 225 | `/hrm-dashboard` | Contextual / Unlinked | No | No | `NATIVE_MOBILE_SCREEN` | `/(tabs)/home | /hr` | IMPLEMENTED |
| 226 | `/milestones` | Project & Team Delivery -> Milestones | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/projects` | IMPLEMENTED |
| 227 | `/project-report` | Project & Team Delivery -> Project Report | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/projects` | IMPLEMENTED |
| 228 | `/projects` | Project & Team Delivery -> Projects Workspace | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/projects` | IMPLEMENTED |
| 229 | `/projects/workload` | Project & Team Delivery -> Team Workload | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/projects` | IMPLEMENTED |
| 230 | `/settings/email-accounts` | APPS -> Mail | No | No | `SHARED_REUSABLE_SCREEN` | `/apps/mail` | IMPLEMENTED |
| 231 | `/sourcing-campaigns` | Talent & Growth -> Recruitment (ATS) | No | No | `MOBILE_ADAPTED_SCREEN` | `/hr/recruitment` | IMPLEMENTED |
| 232 | `/timesheets` | Project & Team Delivery -> Project Timesheets | No | No | `SHARED_REUSABLE_SCREEN` | `/hr/timesheets` | IMPLEMENTED |
