# MASTERHRMS — Web Menu & Submenu Inventory

**Audit Date:** 2026-12-14  
**Authoritative Registry Files:** `CMS/src/nav/hr-sidebar.ts`, `CMS/src/nav/employee-sidebar.ts`, `CMS/src/nav/common-apps.ts`, `CMS/src/components/dreams-sidebar.tsx`.

## Summary Counts
| Portal | Top-Level Menus | Submenus / Leaves | Common App Groups | Common App Links | Broken Sidebar Targets |
|---|---:|---:|---:|---:|---:|
| HR Portal | 33 | 180 | 4 | 12 | 0 |
| Employee Portal | 32 | 87 | 4 | 9 | 0 |
| Manager Section | 5 | 5 | 4 | 10 | 0 |

## Common Apps Registry (Section 2: APPS)
| App ID | Label | Icon | HR Canonical | Employee Canonical | Children Links |
|---|---|---|---|---|---|
| `chat` | Chat | `ph-chat-circle-dots` | `/hr/chat` | `/me/chat` | Personal Chat, Group Chat, Contacts, Call History |
| `calendar` | Calendar | `ph-calendar` | `/hr/calendar` | `/me/calendar` | Workspace Calendar |
| `tasks-todo` | Tasks & To-do | `ph-check-square-offset` | `/hr/todo` | `/me/todo` | Task List (`/hr/todo`), My To-do, Gantt View |
| `mail` | Mail | `ph-envelope-simple` | `/email` | `/email` | Mail Inbox (`/email`), Email Accounts (`/settings/email-accounts`) |

## HR Portal Complete Menu Tree
| Section | Menu | Submenu / Child | Path | Permission | Add-on / Core Module |
|---|---|---|---|---|---|
| Overview | HR Dashboard | — | `/hr/dashboard` | `hrm.dashboard.view` | `—` |
| Overview | Approvals Center | — | `/hr/approvals` | `hrm.approvals.view` | `—` |
| Overview | Notifications | — | `/hr/notifications` | `hrm.dashboard.view` | `—` |
| Overview | Profile Change Requests | — | `/hr/requests/profile-changes` | `hrm.employees.edit` | `—` |
| Project & Team Delivery | Projects Workspace | — | `/projects` | `—` | `projects` |
| Project & Team Delivery | Team Workload | — | `/projects/workload` | `—` | `projects` |
| Project & Team Delivery | Milestones | — | `/milestones` | `—` | `projects` |
| Project & Team Delivery | Project Timesheets | — | `/timesheets` | `—` | `projects` |
| Project & Team Delivery | Project Report | — | `/project-report` | `—` | `projects` |
| Workforce Management | Employees | Employee Directory | `/hr/employees` | `hrm.employees.view` | `—` |
| Workforce Management | Employees | Add Employee | `/hr/employees/new` | `hrm.employees.create` | `—` |
| Workforce Management | Employees | Import Employees | `/hr/employees/import` | `hrm.employees.create` | `—` |
| Workforce Management | Employees | Workforce Planning | `/hr/workforce-planning` | `hrm.workforce-planning.view` | `workforce-planning` |
| Workforce Management | Organization Structure | Organization Structure | `/hr/organization` | `hrm.departments.view` | `—` |
| Workforce Management | Organization Structure | Branches | `/hr/organization/branches` | `hrm.branches.view` | `—` |
| Workforce Management | Organization Structure | Departments | `/hr/organization/departments` | `hrm.departments.view` | `—` |
| Workforce Management | Organization Structure | Designations | `/hr/organization/designations` | `hrm.designations.view` | `—` |
| Workforce Management | Organization Structure | Manager Changes | `/hr/organization/manager-changes` | `hrm.employees.edit` | `—` |
| Workforce Management | Organization Structure | Holidays | `/hr/organization/holidays` | `hrm.holidays.view` | `—` |
| Workforce Management | Organization Structure | Announcements | `/hr/organization/announcements` | `hrm.announcements.view` | `—` |
| Workforce Management | Organization Structure | Employee Suggestions | `/hr/organization/suggestions` | `hrm.suggestions.view` | `—` |
| Workforce Management | Organization Structure | Document Types | `/hr/organization/document-types` | `hrm.employee-document-types.view` | `—` |
| Workforce Management | Organization Structure | Award Types | `/hr/organization/award-types` | `hrm.award-types.view` | `—` |
| Workforce Management | Organization Structure | Certificate Templates | `/hr/organization/certificate-templates` | `hrm.hrm-documents.view` | `—` |
| Workforce Management | Organization Structure | Certificate Branding | `/hr/organization/certificate-branding` | `hrm.hrm-documents.manage` | `—` |
| Workforce Management | Organization Structure | Career Page SEO | `/hr/organization/career-page-seo` | `hrm.recruitment.manage` | `—` |
| Workforce Management | Attendance | Attendance Hub | `/hr/attendance` | `hrm.attendance.view` | `—` |
| Workforce Management | Attendance | Monthly Matrix & Web Check-in | `/hr/attendance/matrix` | `hrm.attendance.view` | `—` |
| Workforce Management | Attendance | Attendance Records | `/hr/attendance/records` | `hrm.attendance.view` | `—` |
| Workforce Management | Attendance | Live Attendance | `/hr/attendance/live` | `hrm.attendance.view` | `—` |
| Workforce Management | Attendance | Daily Reports | `/hr/attendance/daily-reports` | `hrm.attendance.view` | `—` |
| Workforce Management | Attendance | Verification Masters (Geo/IP/QR/Site) | `/hr/attendance/verification` | `hrm.attendance.manage` | `—` |
| Workforce Management | Attendance | Smart Attendance & Selfie | `/hr/attendance/smart` | `hrm.attendance.view` | `smart-attendance` |
| Workforce Management | Attendance | Shop-Floor Kiosk Mode | `/hr/attendance/kiosk` | `hrm.attendance.manage` | `smart-attendance` |
| Workforce Management | Attendance | Timesheets | `/hr/attendance/timesheets` | `hrm.timesheets.view` | `—` |
| Workforce Management | Attendance | Attendance Regularizations | `/hr/attendance/regularizations` | `hrm.attendance-regularizations.view` | `—` |
| Workforce Management | Attendance | Overtime Requests | `/hr/attendance/overtime` | `hrm.overtimes.view` | `—` |
| Workforce Management | Attendance | Work From Home (WFH) | `/hr/attendance/wfh` | `hrm.attendance.view` | `—` |
| Workforce Management | Attendance | Shifts | `/hr/attendance/shifts` | `hrm.shifts.view` | `—` |
| Workforce Management | Attendance | Shift Swap Requests | `/hr/attendance/shift-swaps` | `hrm.shift-swaps.view` | `—` |
| Workforce Management | Attendance | Attendance Policies | `/hr/attendance/policies` | `hrm.attendance-policies.view` | `—` |
| Workforce Management | Attendance | Biometric Devices | `/hr/attendance/devices` | `hrm.biometric.view` | `—` |
| Workforce Management | Leave Management | Leave Hub | `/hr/leave` | `hrm.leave.view` | `—` |
| Workforce Management | Leave Management | Leave Applications | `/hr/leave/applications` | `hrm.leave-applications.view` | `—` |
| Workforce Management | Leave Management | Leave Balances | `/hr/leave/balances` | `hrm.leave-balance.view` | `—` |
| Workforce Management | Leave Management | Leave Types | `/hr/leave/types` | `hrm.leave-types.view` | `—` |
| Workforce Management | Leave Management | Leave Policies | `/hr/leave/policies` | `hrm.leave-policies.view` | `—` |
| Workforce Management | Leave Management | Encashment & Comp-Off | `/hr/leave/encashment-compoff` | `hrm.leave-applications.manage_status` | `—` |
| Workforce Management | Field Operations | Field Monitoring & SOS | `/hr/field/monitoring` | `hrm.attendance.view` | `—` |
| Workforce Management | Field Operations | Field Tasks, Routes & Targets | `/hr/field/sales-ops` | `hrm.attendance.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Recruitment Overview | `/hr/recruitment` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Job Postings | `/hr/recruitment/job-postings` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Hiring Pipeline | `/hr/recruitment/pipeline` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Candidates | `/hr/recruitment/candidates` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Interviews | `/hr/recruitment/interviews` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Assessments | `/hr/recruitment/assessments` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Offer Letters | `/hr/recruitment/offers` | `hrm.recruitment.approve` | `—` |
| Talent & Growth | Recruitment (ATS) | Offer Templates | `/hr/recruitment/offer-templates` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Onboarding | `/hr/recruitment/onboarding` | `hrm.onboarding.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Candidate Onboarding | `/hr/recruitment/candidate-onboarding` | `hrm.onboarding.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Pre-boarding & KYC | `/hr/recruitment/preboarding` | `hrm.onboarding.view` | `preboarding-bgv` |
| Talent & Growth | Recruitment (ATS) | Onboarding Checklists | `/hr/recruitment/onboarding-checklists` | `hrm.onboarding.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Onboarding Check Items | `/hr/recruitment/check-items` | `hrm.onboarding.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Employee Referrals | `/hr/recruitment/referrals` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Sourcing Campaigns | `/sourcing-campaigns` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Campus Hiring | `/hr/recruitment/campus` | `hrm.recruitment.view` | `—` |
| Talent & Growth | Recruitment (ATS) | Job Categories | `/hr/recruitment/job-categories` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Job Types | `/hr/recruitment/job-types` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Job Locations | `/hr/recruitment/job-locations` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Candidate Sources | `/hr/recruitment/candidate-sources` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Interview Types | `/hr/recruitment/interview-types` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Interview Rounds | `/hr/recruitment/interview-rounds` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Recruitment (ATS) | Career Site | `/hr/recruitment/career-site` | `hrm.recruitment.manage` | `—` |
| Talent & Growth | Employee Lifecycle | Lifecycle Hub | `/hr/lifecycle` | `hrm.employees.view` | `—` |
| Talent & Growth | Employee Lifecycle | Probation Tracking | `/hr/lifecycle/probation` | `hrm.employees.view` | `—` |
| Talent & Growth | Employee Lifecycle | Promotions | `/hr/lifecycle/promotions` | `hrm.promotions.view` | `—` |
| Talent & Growth | Employee Lifecycle | Transfers | `/hr/lifecycle/transfers` | `hrm.employee-transfers.view` | `—` |
| Talent & Growth | Employee Lifecycle | Business Trips | `/hr/lifecycle/trips` | `hrm.trips.view` | `—` |
| Talent & Growth | Employee Lifecycle | Warnings | `/hr/lifecycle/warnings` | `hrm.warnings.view` | `—` |
| Talent & Growth | Employee Lifecycle | Disciplinary Appeals | `/hr/lifecycle/appeals` | `hrm.warnings.view` | `—` |
| Talent & Growth | Employee Lifecycle | Complaints | `/hr/lifecycle/complaints` | `hrm.complaints.view` | `—` |
| Talent & Growth | Employee Lifecycle | Resignations | `/hr/lifecycle/resignations` | `hrm.resignations.view` | `—` |
| Talent & Growth | Employee Lifecycle | Notice Period Tracker | `/hr/lifecycle/notice-period` | `hrm.resignations.view` | `—` |
| Talent & Growth | Employee Lifecycle | Terminations | `/hr/lifecycle/terminations` | `hrm.terminations.view` | `—` |
| Talent & Growth | Employee Lifecycle | Exits & Clearance | `/hr/lifecycle/exits` | `hrm.terminations.view` | `—` |
| Talent & Growth | Employee Lifecycle | Exit 2.0 & Alumni | `/hr/lifecycle/exit-intelligence` | `hrm.terminations.view` | `exit-intelligence` |
| Talent & Growth | Performance & OKRs | Performance Hub | `/hr/performance` | `hrm.performance.view` | `—` |
| Talent & Growth | Performance & OKRs | OKRs & Goals | `/hr/performance/goals` | `hrm.performance.view` | `—` |
| Talent & Growth | Performance & OKRs | Review Indicators | `/hr/performance/indicators` | `hrm.performance.manage` | `—` |
| Talent & Growth | Performance & OKRs | Indicator Categories | `/hr/performance/indicator-categories` | `hrm.performance.manage` | `—` |
| Talent & Growth | Performance & OKRs | Review Cycles | `/hr/performance/cycles` | `hrm.performance.manage` | `—` |
| Talent & Growth | Performance & OKRs | Employee Reviews | `/hr/performance/reviews` | `hrm.performance.view` | `—` |
| Talent & Growth | Performance & OKRs | Schedule Reviews | `/hr/performance/reviews/schedule` | `hrm.performance.manage` | `—` |
| Talent & Growth | Performance & OKRs | Appraisal Cycles & 9-Box | `/hr/performance/appraisals` | `hrm.performance.view` | `appraisal-cycles` |
| Talent & Growth | Performance & OKRs | Continuous Feedback | `/hr/performance/feedback` | `hrm.performance.view` | `appraisal-cycles` |
| Talent & Growth | Performance & OKRs | Performance Improvement (PIP) | `/hr/performance/pip` | `hrm.performance.manage` | `—` |
| Talent & Growth | Performance & OKRs | Succession & Skills Matrix | `/hr/talent/succession-skills` | `hrm.performance.view` | `succession-skills` |
| Talent & Growth | Training & LMS | Training Overview | `/hr/training` | `hrm.training.view` | `—` |
| Talent & Growth | Training & LMS | Training Dashboard | `/hr/training/employee-trainings/dashboard` | `hrm.training.view` | `—` |
| Talent & Growth | Training & LMS | Training Programs | `/hr/training/programs` | `hrm.training.view` | `—` |
| Talent & Growth | Training & LMS | Training Types | `/hr/training/types` | `hrm.training.manage` | `—` |
| Talent & Growth | Training & LMS | Training Sessions | `/hr/training/sessions` | `hrm.training.view` | `—` |
| Talent & Growth | Training & LMS | Employee Trainings | `/hr/training/employee-trainings` | `hrm.training.view` | `—` |
| Talent & Growth | Training & LMS | Certifications | `/hr/training/certifications` | `hrm.training.view` | `—` |
| Talent & Growth | Engagement & Awards | Engagement, eNPS & Kudos | `/hr/engagement` | `hrm.engagement.view` | `engagement-suite` |
| Talent & Growth | Engagement & Awards | Awards Directory | `/hr/awards` | `hrm.awards.view` | `—` |
| Finance & Assets | Payroll Management | Payroll Home | `/hr/payroll/dashboard` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Payroll Hub | `/hr/payroll` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Payroll Command Hub | `/hr/payroll/command-hub` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Pay Calendar | `/hr/payroll/calendar` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Payroll Autopilot | `/hr/payroll/autopilot` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Variable Inputs | `/hr/payroll/variable-inputs` | `hrm.payrolls.view` | `—` |
| Finance & Assets | Payroll Management | Payroll Runs | `/hr/payroll/runs` | `hrm.payrolls.view` | `—` |
| Finance & Assets | Payroll Management | Off-Cycle Runs | `/hr/payroll/off-cycle` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | What-If Simulator | `/hr/payroll/simulator` | `hrm.payrolls.view` | `—` |
| Finance & Assets | Payroll Management | Payroll Approvals | `/hr/payroll/approvals` | `hrm.payrolls.view` | `—` |
| Finance & Assets | Payroll Management | Bulk Payments & Routing | `/hr/payroll/disbursements` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Contractor Payments | `/hr/payroll/contractors` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Final Pay (F&F) | `/hr/payroll/final-pay` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Payslips | `/hr/payroll/payslips` | `hrm.payslip.view` | `—` |
| Finance & Assets | Payroll Management | Payslip Template | `/hr/payroll/payslips/template` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Payslip Delivery Insights | `/hr/payroll/payslips/insights` | `hrm.payslip.view` | `—` |
| Finance & Assets | Payroll Management | Employee Salaries | `/hr/payroll/employee-salaries` | `hrm.set-salary.view` | `—` |
| Finance & Assets | Payroll Management | Salary Structures | `/hr/payroll/structures` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Salary Components | `/hr/payroll/components` | `hrm.allowances.view` | `—` |
| Finance & Assets | Payroll Management | Shift Allowance Rules | `/hr/payroll/components/shift-rules` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Compensation & Increments | `/hr/payroll/compensation` | `hrm.payrolls.manage` | `compensation-planning` |
| Finance & Assets | Payroll Management | Reimbursements & Loans | `/hr/payroll/reimbursements-loans` | `hrm.loans.view` | `—` |
| Finance & Assets | Payroll Management | Earned Wage Access (EWA) | `/hr/payroll/ewa` | `hrm.payroll.view` | `earned-wage-access` |
| Finance & Assets | Payroll Management | Tax Declarations & TDS | `/hr/payroll/tax` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Year-End Tax True-Up | `/hr/payroll/tax/year-end` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Statutory Programs | `/hr/payroll/statutory-programs` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Statutory Forms | `/hr/payroll/forms` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Statutory Registers | `/hr/payroll/statutory-registers` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Bank Accounts & Top-Up | `/hr/payroll/bank-accounts` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Cost Allocation | `/hr/payroll/cost-allocation` | `hrm.payroll.view` | `—` |
| Finance & Assets | Payroll Management | Accounting & GL Sync | `/hr/payroll/accounting-sync` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Payroll Billing | `/hr/payroll/billing` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Payroll Setup | `/hr/payroll/setup` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Payroll Management | Payroll Settings | `/hr/payroll/settings` | `hrm.payrolls.manage` | `—` |
| Finance & Assets | Benefits & Compliance | Benefits, Insurance & ESOP | `/hr/benefits` | `hrm.benefits.view` | `benefits-admin` |
| Finance & Assets | Benefits & Compliance | POSH & Statutory Calendar | `/hr/compliance/posh-calendar` | `hrm.compliance.view` | `posh-compliance` |
| Finance & Assets | Benefits & Compliance | Contract Labour (CLRA) | `/hr/compliance/clra` | `hrm.compliance.view` | `clra-management` |
| Finance & Assets | Benefits & Compliance | Plant Operations | `/hr/plant-operations` | `hrm.plant-operations.view` | `plant-operations` |
| Finance & Assets | Assets Management | Assets Register | `/hr/assets` | `hrm.assets.view` | `—` |
| Finance & Assets | Assets Management | Asset Types | `/hr/assets/types` | `hrm.assets.manage` | `—` |
| Finance & Assets | Assets Management | Asset Depreciation | `/hr/assets/depreciation` | `hrm.assets.view` | `—` |
| Finance & Assets | Assets Management | Requests & Maintenance | `/hr/assets/requests-maintenance` | `hrm.assets.approve` | `—` |
| Communication & Documents | Meetings & Video | Meetings | `/hr/meetings` | `hrm.meetings.view` | `—` |
| Communication & Documents | Meetings & Video | Action Items | `/hr/meetings/action-items` | `hrm.meetings.view` | `—` |
| Communication & Documents | Meetings & Video | Meeting Rooms | `/hr/meetings/rooms` | `hrm.meetings.manage` | `—` |
| Communication & Documents | Meetings & Video | Meeting Types | `/hr/meetings/types` | `hrm.meetings.manage` | `—` |
| Communication & Documents | Meetings & Video | Zoom Meetings | `/hr/zoom-meetings` | `hrm.meetings.view` | `—` |
| Communication & Documents | Documents & Contracts | HR Documents Vault | `/hr/documents` | `hrm.hrm-documents.view` | `—` |
| Communication & Documents | Documents & Contracts | Document Categories | `/hr/documents/categories` | `hrm.hrm-documents.manage` | `—` |
| Communication & Documents | Documents & Contracts | Document Compliance | `/hr/documents/compliance` | `hrm.hrm-documents.view` | `—` |
| Communication & Documents | Documents & Contracts | Employee Contracts | `/hr/documents/contracts` | `hrm.contracts.view` | `—` |
| Communication & Documents | Documents & Contracts | Contract Templates | `/hr/documents/contract-templates` | `hrm.contracts.manage` | `—` |
| Communication & Documents | Documents & Contracts | HR Letters & Requests | `/hr/documents/letters` | `hrm.hrm-documents.view` | `—` |
| Communication & Documents | Documents & Contracts | Document Templates | `/hr/documents/templates` | `hrm.hrm-documents.manage` | `—` |
| Communication & Documents | Documents & Contracts | Acknowledgements | `/hr/documents/acknowledgements` | `hrm.acknowledgments.view` | `—` |
| Communication & Documents | Files & HR Bot | File Manager | `/hr/files` | `hrm.hrm-documents.view` | `—` |
| Communication & Documents | Files & HR Bot | WhatsApp HR Bot | `/hr/communications/whatsapp-bot` | `hrm.communications.view` | `whatsapp-ess-bot` |
| Reports, Analytics & AI | HR Reports | Headcount & Attrition Report | `/hr/reports/headcount` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Attrition Analysis Report | `/hr/reports/attrition` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Attendance Report | `/hr/reports/attendance` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Leave Report | `/hr/reports/leave` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Payroll Report | `/hr/reports/payroll` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Performance Report | `/hr/reports/performance` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Recruitment Report | `/hr/reports/recruitment` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Training & LMS Report | `/hr/reports/training` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Statutory Report | `/hr/reports/statutory` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | HR Reports | Custom Reports | `/hr/reports/custom` | `hrm.reports.view` | `—` |
| Reports, Analytics & AI | People Analytics & AI Copilot | — | `/hr/analytics/people-ai` | `hrm.analytics.view` | `people-analytics-ai` |
| Reports, Analytics & AI | AI Agent Governance & Undo | — | `/hr/ai-agents` | `hrm.analytics.view` | `—` |
| HR & System Settings | HR Settings Hub | — | `/hr/settings` | `hrm.hr-settings.view` | `—` |
| HR & System Settings | HR Policies | — | `/hr/settings/hr-policies` | `hrm.company-policies.view` | `—` |
| HR & System Settings | Reminder Automation | — | `/hr/settings/reminders` | `hrm.hr-settings.manage` | `—` |
| HR & System Settings | Enterprise Integrations Hub | — | `/hr/integrations/enterprise` | `hrm.hr-settings.manage` | `enterprise-integrations` |
| HR & System Settings | My Profile | — | `/hr/profile` | `hrm.dashboard.view` | `—` |

## Employee Portal & Manager Menu Tree
| Section | Menu | Submenu / Child | Path | Permission | Add-on / Core Module |
|---|---|---|---|---|---|
| Overview | My Dashboard | — | `/me/dashboard` | `—` | `—` |
| Overview | My Approvals | — | `/me/approvals` | `—` | `—` |
| Overview | Team Manager Hub | — | `/me/team/hub` | `—` | `—` |
| Overview | My Projects | All My Projects | `/me/projects` | `project.dashboard.view OR project.tasks.view OR project.projects.view` | `projects` |
| Overview | My Projects | My Project Tasks | `/me/projects?tab=tasks` | `project.tasks.view OR project.dashboard.view` | `projects` |
| Overview | My Projects | Project Discussions | `/me/projects?tab=discussions` | `project.discussions.view OR project.dashboard.view OR project.tasks.view` | `projects` |
| Overview | My Projects | Project Team | `/me/projects?tab=members` | `project.members.view OR project.dashboard.view OR project.tasks.view` | `projects` |
| Overview | My Projects | Project Files | `/me/projects?tab=files` | `project.files.view OR project.dashboard.view OR project.tasks.view` | `projects` |
| Overview | My Notes | — | `/me/notes` | `—` | `—` |
| Overview | My Reminders | — | `/me/notifications/reminders` | `—` | `—` |
| Overview | My Notifications | — | `/me/notifications` | `—` | `—` |
| Overview | My Feedback & Suggestions | — | `/me/feedback` | `—` | `—` |
| Overview | My Profile Requests | — | `/me/profile/change-requests` | `—` | `—` |
| My Work & Time | Colleague Directory | — | `/me/employees` | `—` | `—` |
| My Work & Time | Company & Holidays | Organization Chart | `/me/organization/structure` | `—` | `—` |
| My Work & Time | Company & Holidays | Company Holidays | `/me/organization/holidays` | `—` | `—` |
| My Work & Time | Company & Holidays | Company Announcements | `/me/organization/announcements` | `—` | `—` |
| My Work & Time | My Attendance | My Selfie & Field Punch | `/me/attendance/smart` | `—` | `smart-attendance` |
| My Work & Time | My Attendance | My Attendance | `/me/attendance/records` | `—` | `—` |
| My Work & Time | My Attendance | My Attendance Requests | `/me/attendance/requests` | `—` | `—` |
| My Work & Time | My Attendance | My Daily Report | `/me/attendance/daily-report` | `—` | `—` |
| My Work & Time | My Attendance | My Timesheet | `/me/attendance/timesheet` | `—` | `—` |
| My Work & Time | My Attendance | My Regularizations | `/me/attendance/regularizations` | `—` | `—` |
| My Work & Time | My Attendance | My WFH Requests | `/me/attendance/wfh` | `—` | `—` |
| My Work & Time | My Attendance | My Shift | `/me/attendance/shifts` | `—` | `—` |
| My Work & Time | My Attendance | My Shift Swaps | `/me/attendance/shift-swaps` | `—` | `—` |
| My Work & Time | My Attendance | Attendance Policy | `/me/attendance/policies` | `—` | `—` |
| My Work & Time | My Leave | My Leave | `/me/leave/applications` | `—` | `—` |
| My Work & Time | My Leave | My Leave Balance | `/me/leave/balance` | `—` | `—` |
| My Work & Time | My Leave | Team Leave Calendar | `/me/leave/team-calendar` | `—` | `—` |
| My Work & Time | My Leave | My Comp-Off & Encashment | `/me/leave/encashment-compoff` | `—` | `—` |
| My Work & Time | My Leave | Leave Policy | `/me/leave/policies` | `—` | `—` |
| My Career & Growth | Internal Careers & Referrals | Internal Job Openings | `/me/recruitment/job-postings` | `—` | `—` |
| My Career & Growth | Internal Careers & Referrals | My Interviews | `/me/recruitment/interviews` | `—` | `—` |
| My Career & Growth | Internal Careers & Referrals | My Onboarding | `/me/recruitment/onboarding` | `—` | `—` |
| My Career & Growth | Internal Careers & Referrals | My Assessments | `/me/recruitment/assessments` | `—` | `—` |
| My Career & Growth | Internal Careers & Referrals | My Career & Referrals | `/me/recruitment/career` | `—` | `—` |
| My Career & Growth | My Career Journey | My Awards | `/me/awards` | `—` | `—` |
| My Career & Growth | My Career Journey | Lifecycle Awards | `/me/lifecycle/awards` | `—` | `—` |
| My Career & Growth | My Career Journey | My Promotions | `/me/lifecycle/promotions` | `—` | `—` |
| My Career & Growth | My Career Journey | My Transfers | `/me/lifecycle/transfers` | `—` | `—` |
| My Career & Growth | My Career Journey | My Warnings & Notices | `/me/lifecycle/warnings` | `—` | `—` |
| My Career & Growth | My Career Journey | My Resignation | `/me/lifecycle/resignation` | `—` | `—` |
| My Career & Growth | My Career Journey | My Exit Clearance | `/me/lifecycle/exit` | `—` | `—` |
| My Career & Growth | My Career Journey | My Business Trips | `/me/lifecycle/trips` | `—` | `—` |
| My Career & Growth | My Career Journey | My Grievances & Complaints | `/me/lifecycle/complaints` | `—` | `—` |
| My Career & Growth | My Performance | My Appraisals & 360° | `/me/performance/appraisals` | `—` | `appraisal-cycles` |
| My Career & Growth | My Performance | My Skills & Career | `/me/career-skills` | `—` | `succession-skills` |
| My Career & Growth | My Performance | Appraisal Cycles | `/me/performance/cycles` | `—` | `—` |
| My Career & Growth | My Performance | Performance Rubrics | `/me/performance/indicators` | `—` | `—` |
| My Career & Growth | My Performance | My Performance Reviews | `/me/performance/reviews` | `—` | `—` |
| My Career & Growth | My Performance | My Goals & OKRs | `/me/performance/goals` | `—` | `—` |
| My Career & Growth | My Learning & Training | My Trainings | `/me/training/trainings` | `—` | `—` |
| My Career & Growth | My Learning & Training | My Training Sessions | `/me/training/sessions` | `—` | `—` |
| My Career & Growth | My Learning & Training | Training Catalog | `/me/training/programs` | `—` | `—` |
| My Career & Growth | My Learning & Training | My Certifications | `/me/training/certifications` | `—` | `—` |
| My Pay & Assets | My Pay & Tax | My Payslips | `/me/payroll/payslips` | `—` | `—` |
| My Pay & Assets | My Pay & Tax | My Salary Structure | `/me/payroll/salary` | `—` | `—` |
| My Pay & Assets | My Pay & Tax | My Salary Revisions | `/me/payroll/revisions` | `—` | `compensation-planning` |
| My Pay & Assets | My Pay & Tax | My Claims & Loans | `/me/payroll/reimbursements-loans` | `—` | `—` |
| My Pay & Assets | My Pay & Tax | My Tax Declarations | `/me/payroll/tax` | `—` | `—` |
| My Pay & Assets | My Pay & Tax | My Form 16 & Statutory | `/me/payroll/statutory-forms` | `—` | `—` |
| My Pay & Assets | My Pay & Tax | My Earned Wage Access | `/me/payroll/ewa` | `—` | `earned-wage-access` |
| My Pay & Assets | My Pay & Tax | My Benefits & ESOPs | `/me/benefits` | `—` | `benefits-admin` |
| My Pay & Assets | My Assets | Assets Overview | `/me/assets/dashboard` | `—` | `—` |
| My Pay & Assets | My Assets | My Assigned Assets | `/me/assets` | `—` | `—` |
| My Pay & Assets | My Assets | My Asset Requests | `/me/assets/requests` | `—` | `—` |
| My Pay & Assets | My Assets | Equipment Catalog | `/me/assets/types` | `—` | `—` |
| My Pay & Assets | My Assets | Asset Valuation | `/me/assets/depreciations` | `—` | `—` |
| My Communication & Docs | My Meetings | My Meetings | `/me/meetings` | `—` | `—` |
| My Communication & Docs | My Meetings | Meeting Hub | `/meeting-hub` | `—` | `—` |
| My Communication & Docs | My Meetings | My Action Items | `/me/meetings/action-items` | `—` | `—` |
| My Communication & Docs | My Video Meetings | — | `/me/zoom-meetings` | `—` | `—` |
| My Communication & Docs | My Documents | My Documents Vault | `/me/documents` | `—` | `—` |
| My Communication & Docs | My Documents | My Letter Requests | `/me/documents/requests` | `—` | `—` |
| My Communication & Docs | My Documents | My Contracts | `/me/documents/contracts` | `—` | `—` |
| My Communication & Docs | My Documents | My Policy Acknowledgements | `/me/documents/acknowledgements` | `—` | `—` |
| My Communication & Docs | My Support Tickets | — | `/me/helpdesk` | `—` | `—` |
| My Communication & Docs | WhatsApp HR Assistant | — | `/me/whatsapp-assistant` | `—` | `whatsapp-ess-bot` |
| My Communication & Docs | Social Wall & Kudos | — | `/me/engagement` | `—` | `engagement-suite` |
| My Communication & Docs | Safe Workplace (POSH) | — | `/me/posh` | `—` | `posh-compliance` |
| My Files & Account | My Files | — | `/me/files` | `—` | `—` |
| My Files & Account | My Profile Card | — | `/me/profile` | `—` | `—` |
| My Files & Account | My Profile & Account | — | `/me/account` | `—` | `—` |
| My Files & Account | Device & Browser Permissions | — | `/me/permissions` | `—` | `—` |
| My Files & Account | Report a Bug | — | `/me/report-bug` | `—` | `—` |
| My Files & Account | My Preferences | — | `/me/settings` | `—` | `—` |
| MANAGER ONLY | Manager Hub | — | `/me/team/hub` | `manager.team.view` | `—` |
| MANAGER ONLY | My Team | — | `/me/team` | `manager.team.view` | `—` |
| MANAGER ONLY | Approvals | — | `/me/approvals` | `hrm.leave.approve|hrm.attendance.approve` | `—` |
| MANAGER ONLY | Team Projects | — | `/me/projects` | `—` | `projects` |
| MANAGER ONLY | Team Timesheets | — | `/timesheets` | `—` | `projects` |
