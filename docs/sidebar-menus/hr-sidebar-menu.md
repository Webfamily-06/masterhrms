# HR Sidebar Menu (`/hr/*`)

> **Source:** [`hr-sidebar.ts`](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/hr-sidebar.ts), [`todo-navigation.ts`](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/todo-navigation.ts), & [`chat-navigation.ts`](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/chat-navigation.ts)

---

## 1. OVERVIEW

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| — | HR Dashboard | `/hr/dashboard` | `hrm.dashboard.view` |
| — | Approvals Center | `/hr/approvals` | `hrm.approvals.view` |
| — | Calendar | `/hr/calendar` | `hrm.events.view` *(HR-only, skipped in Tenant embed)* |
| Todo & Tasks | Todo | `/hr/todo` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| Todo & Tasks | Gantt | `/hr/todo/gantt` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| Chat | Personal | `/hr/chat` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| Chat | Group | `/hr/chat/groups` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| Chat | Contacts | `/hr/chat/contacts` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| Chat | Call Logs | `/hr/chat/calls` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| — | Notifications | `/hr/notifications` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
| — | Profile Change Requests | `/hr/requests/profile-changes` | `hrm.employees.edit` |

---

## 2. PROJECT & TEAM DELIVERY *(Core: `projects`; skipped in Tenant embed)*

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| — | Projects Workspace | `/projects` | Core: `projects` |
| — | Team Workload | `/projects/workload` | Core: `projects` |
| — | Milestones | `/milestones` | Core: `projects` |
| — | Project Timesheets | `/timesheets` | Core: `projects` |
| — | Project Report | `/project-report` | Core: `projects` |

---

## 3. WORKFORCE MANAGEMENT

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| Employees | Employee Directory | `/hr/employees` | `hrm.employees.view` |
| Employees | Add Employee | `/hr/employees/new` | `hrm.employees.create` |
| Employees | Import Employees | `/hr/employees/import` | `hrm.employees.create` |
| Employees | Workforce Planning | `/hr/workforce-planning` | Add-on: `workforce-planning` |
| Organization Structure | Organization Structure | `/hr/organization` | `hrm.departments.view` |
| Organization Structure | Branches | `/hr/organization/branches` | `hrm.branches.view` |
| Organization Structure | Departments | `/hr/organization/departments` | `hrm.departments.view` |
| Organization Structure | Designations | `/hr/organization/designations` | `hrm.designations.view` |
| Organization Structure | Manager Changes | `/hr/organization/manager-changes` | `hrm.employees.edit` |
| Organization Structure | Holidays | `/hr/organization/holidays` | `hrm.holidays.view` |
| Organization Structure | Announcements | `/hr/organization/announcements` | `hrm.announcements.view` |
| Organization Structure | Employee Suggestions | `/hr/organization/suggestions` | `hrm.suggestions.view` |
| Organization Structure | Document Types | `/hr/organization/document-types` | `hrm.employee-document-types.view` |
| Organization Structure | Award Types | `/hr/organization/award-types` | `hrm.award-types.view` |
| Organization Structure | Certificate Templates | `/hr/organization/certificate-templates` | `hrm.hrm-documents.view` |
| Organization Structure | Certificate Branding | `/hr/organization/certificate-branding` | `hrm.hrm-documents.manage` |
| Organization Structure | Career Page SEO | `/hr/organization/career-page-seo` | `hrm.recruitment.manage` |
| Attendance | Attendance Hub | `/hr/attendance` | `hrm.attendance.view` |
| Attendance | Monthly Matrix & Web Check-in | `/hr/attendance/matrix` | `hrm.attendance.view` |
| Attendance | Attendance Records | `/hr/attendance/records` | `hrm.attendance.view` |
| Attendance | Live Attendance | `/hr/attendance/live` | `hrm.attendance.view` |
| Attendance | Daily Reports | `/hr/attendance/daily-reports` | `hrm.attendance.view` |
| Attendance | Verification Masters (Geo/IP/QR/Site) | `/hr/attendance/verification` | `hrm.attendance.manage` |
| Attendance | Smart Attendance & Selfie | `/hr/attendance/smart` | Add-on: `smart-attendance` |
| Attendance | Shop-Floor Kiosk Mode | `/hr/attendance/kiosk` | Add-on: `smart-attendance` |
| Attendance | Timesheets | `/hr/attendance/timesheets` | `hrm.timesheets.view` |
| Attendance | Attendance Regularizations | `/hr/attendance/regularizations` | `hrm.attendance-regularizations.view` |
| Attendance | Overtime Requests | `/hr/attendance/overtime` | `hrm.overtimes.view` |
| Attendance | Work From Home (WFH) | `/hr/attendance/wfh` | `hrm.attendance.view` |
| Attendance | Shifts | `/hr/attendance/shifts` | `hrm.shifts.view` |
| Attendance | Shift Swap Requests | `/hr/attendance/shift-swaps` | `hrm.shift-swaps.view` |
| Attendance | Attendance Policies | `/hr/attendance/policies` | `hrm.attendance-policies.view` |
| Attendance | Biometric Devices | `/hr/attendance/devices` | `hrm.biometric.view` |
| Leave Management | Leave Hub | `/hr/leave` | `hrm.leave.view` |
| Leave Management | Leave Applications | `/hr/leave/applications` | `hrm.leave-applications.view` |
| Leave Management | Leave Balances | `/hr/leave/balances` | `hrm.leave-balance.view` |
| Leave Management | Leave Types | `/hr/leave/types` | `hrm.leave-types.view` |
| Leave Management | Leave Policies | `/hr/leave/policies` | `hrm.leave-policies.view` |
| Leave Management | Encashment & Comp-Off | `/hr/leave/encashment-compoff` | `hrm.leave-applications.manage_status` |
| Field Operations | Field Monitoring & SOS | `/hr/field/monitoring` | `hrm.attendance.view` |
| Field Operations | Field Tasks, Routes & Targets | `/hr/field/sales-ops` | `hrm.attendance.view` |

---

## 4. TALENT & GROWTH

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| Recruitment (ATS) | Recruitment Overview | `/hr/recruitment` | `hrm.recruitment.view` |
| Recruitment (ATS) | Job Postings | `/hr/recruitment/job-postings` | `hrm.recruitment.view` |
| Recruitment (ATS) | Hiring Pipeline | `/hr/recruitment/pipeline` | `hrm.recruitment.view` |
| Recruitment (ATS) | Candidates | `/hr/recruitment/candidates` | `hrm.recruitment.view` |
| Recruitment (ATS) | Interviews | `/hr/recruitment/interviews` | `hrm.recruitment.view` |
| Recruitment (ATS) | Assessments | `/hr/recruitment/assessments` | `hrm.recruitment.view` |
| Recruitment (ATS) | Offer Letters | `/hr/recruitment/offers` | `hrm.recruitment.approve` |
| Recruitment (ATS) | Offer Templates | `/hr/recruitment/offer-templates` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Onboarding | `/hr/recruitment/onboarding` | `hrm.onboarding.view` |
| Recruitment (ATS) | Candidate Onboarding | `/hr/recruitment/candidate-onboarding` | `hrm.onboarding.view` |
| Recruitment (ATS) | Pre-boarding & KYC | `/hr/recruitment/preboarding` | Add-on: `preboarding-bgv` |
| Recruitment (ATS) | Onboarding Checklists | `/hr/recruitment/onboarding-checklists` | `hrm.onboarding.manage` |
| Recruitment (ATS) | Onboarding Check Items | `/hr/recruitment/check-items` | `hrm.onboarding.manage` |
| Recruitment (ATS) | Employee Referrals | `/hr/recruitment/referrals` | `hrm.recruitment.view` |
| Recruitment (ATS) | Sourcing Campaigns | `/sourcing-campaigns` | `hrm.recruitment.view` |
| Recruitment (ATS) | Campus Hiring | `/hr/recruitment/campus` | `hrm.recruitment.view` |
| Recruitment (ATS) | Job Categories | `/hr/recruitment/job-categories` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Job Types | `/hr/recruitment/job-types` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Job Locations | `/hr/recruitment/job-locations` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Candidate Sources | `/hr/recruitment/candidate-sources` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Interview Types | `/hr/recruitment/interview-types` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Interview Rounds | `/hr/recruitment/interview-rounds` | `hrm.recruitment.manage` |
| Recruitment (ATS) | Career Site | `/hr/recruitment/career-site` | `hrm.recruitment.manage` |
| Employee Lifecycle | Lifecycle Hub | `/hr/lifecycle` | `hrm.employees.view` |
| Employee Lifecycle | Probation Tracking | `/hr/lifecycle/probation` | `hrm.employees.view` |
| Employee Lifecycle | Promotions | `/hr/lifecycle/promotions` | `hrm.promotions.view` |
| Employee Lifecycle | Transfers | `/hr/lifecycle/transfers` | `hrm.employee-transfers.view` |
| Employee Lifecycle | Business Trips | `/hr/lifecycle/trips` | `hrm.trips.view` |
| Employee Lifecycle | Warnings | `/hr/lifecycle/warnings` | `hrm.warnings.view` |
| Employee Lifecycle | Disciplinary Appeals | `/hr/lifecycle/appeals` | `hrm.warnings.view` |
| Employee Lifecycle | Complaints | `/hr/lifecycle/complaints` | `hrm.complaints.view` |
| Employee Lifecycle | Resignations | `/hr/lifecycle/resignations` | `hrm.resignations.view` |
| Employee Lifecycle | Notice Period Tracker | `/hr/lifecycle/notice-period` | `hrm.resignations.view` |
| Employee Lifecycle | Terminations | `/hr/lifecycle/terminations` | `hrm.terminations.view` |
| Employee Lifecycle | Exits & Clearance | `/hr/lifecycle/exits` | `hrm.terminations.view` |
| Employee Lifecycle | Exit 2.0 & Alumni | `/hr/lifecycle/exit-intelligence` | Add-on: `exit-intelligence` |
| Performance & OKRs | Performance Hub | `/hr/performance` | `hrm.performance.view` |
| Performance & OKRs | OKRs & Goals | `/hr/performance/goals` | `hrm.performance.view` |
| Performance & OKRs | Review Indicators | `/hr/performance/indicators` | `hrm.performance.manage` |
| Performance & OKRs | Indicator Categories | `/hr/performance/indicator-categories` | `hrm.performance.manage` |
| Performance & OKRs | Review Cycles | `/hr/performance/cycles` | `hrm.performance.manage` |
| Performance & OKRs | Employee Reviews | `/hr/performance/reviews` | `hrm.performance.view` |
| Performance & OKRs | Schedule Reviews | `/hr/performance/reviews/schedule` | `hrm.performance.manage` |
| Performance & OKRs | Appraisal Cycles & 9-Box | `/hr/performance/appraisals` | Add-on: `appraisal-cycles` |
| Performance & OKRs | Continuous Feedback | `/hr/performance/feedback` | Add-on: `appraisal-cycles` |
| Performance & OKRs | Performance Improvement (PIP) | `/hr/performance/pip` | `hrm.performance.manage` |
| Performance & OKRs | Succession & Skills Matrix | `/hr/talent/succession-skills` | Add-on: `succession-skills` |
| Training & LMS | Training Overview | `/hr/training` | `hrm.training.view` |
| Training & LMS | Training Dashboard | `/hr/training/employee-trainings/dashboard` | `hrm.training.view` |
| Training & LMS | Training Programs | `/hr/training/programs` | `hrm.training.view` |
| Training & LMS | Training Types | `/hr/training/types` | `hrm.training.manage` |
| Training & LMS | Training Sessions | `/hr/training/sessions` | `hrm.training.view` |
| Training & LMS | Employee Trainings | `/hr/training/employee-trainings` | `hrm.training.view` |
| Training & LMS | Certifications | `/hr/training/certifications` | `hrm.training.view` |
| Engagement & Awards | Engagement, eNPS & Kudos | `/hr/engagement` | Add-on: `engagement-suite` |
| Engagement & Awards | Awards Directory | `/hr/awards` | `hrm.awards.view` |

---

## 5. FINANCE & ASSETS

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| Payroll Management | Payroll Home | `/hr/payroll/dashboard` | `hrm.payroll.view` |
| Payroll Management | Payroll Hub | `/hr/payroll` | `hrm.payroll.view` |
| Payroll Management | Payroll Command Hub | `/hr/payroll/command-hub` | `hrm.payroll.view` |
| Payroll Management | Pay Calendar | `/hr/payroll/calendar` | `hrm.payroll.view` |
| Payroll Management | Payroll Autopilot | `/hr/payroll/autopilot` | `hrm.payrolls.manage` |
| Payroll Management | Variable Inputs | `/hr/payroll/variable-inputs` | `hrm.payrolls.view` |
| Payroll Management | Payroll Runs | `/hr/payroll/runs` | `hrm.payrolls.view` |
| Payroll Management | Off-Cycle Runs | `/hr/payroll/off-cycle` | `hrm.payrolls.manage` |
| Payroll Management | What-If Simulator | `/hr/payroll/simulator` | `hrm.payrolls.view` |
| Payroll Management | Payroll Approvals | `/hr/payroll/approvals` | `hrm.payrolls.view` |
| Payroll Management | Bulk Payments & Routing | `/hr/payroll/disbursements` | `hrm.payrolls.manage` |
| Payroll Management | Contractor Payments | `/hr/payroll/contractors` | `hrm.payrolls.manage` |
| Payroll Management | Final Pay (F&F) | `/hr/payroll/final-pay` | `hrm.payrolls.manage` |
| Payroll Management | Payslips | `/hr/payroll/payslips` | `hrm.payslip.view` |
| Payroll Management | Payslip Template | `/hr/payroll/payslips/template` | `hrm.payrolls.manage` |
| Payroll Management | Payslip Delivery Insights | `/hr/payroll/payslips/insights` | `hrm.payslip.view` |
| Payroll Management | Employee Salaries | `/hr/payroll/employee-salaries` | `hrm.set-salary.view` |
| Payroll Management | Salary Structures | `/hr/payroll/structures` | `hrm.payrolls.manage` |
| Payroll Management | Salary Components | `/hr/payroll/components` | `hrm.allowances.view` |
| Payroll Management | Shift Allowance Rules | `/hr/payroll/components/shift-rules` | `hrm.payrolls.manage` |
| Payroll Management | Compensation & Increments | `/hr/payroll/compensation` | Add-on: `compensation-planning` |
| Payroll Management | Reimbursements & Loans | `/hr/payroll/reimbursements-loans` | `hrm.loans.view` |
| Payroll Management | Earned Wage Access (EWA) | `/hr/payroll/ewa` | Add-on: `earned-wage-access` |
| Payroll Management | Tax Declarations & TDS | `/hr/payroll/tax` | `hrm.payrolls.manage` |
| Payroll Management | Year-End Tax True-Up | `/hr/payroll/tax/year-end` | `hrm.payrolls.manage` |
| Payroll Management | Statutory Programs | `/hr/payroll/statutory-programs` | `hrm.payroll.view` |
| Payroll Management | Statutory Forms | `/hr/payroll/forms` | `hrm.payroll.view` |
| Payroll Management | Statutory Registers | `/hr/payroll/statutory-registers` | `hrm.payroll.view` |
| Payroll Management | Bank Accounts & Top-Up | `/hr/payroll/bank-accounts` | `hrm.payrolls.manage` |
| Payroll Management | Cost Allocation | `/hr/payroll/cost-allocation` | `hrm.payroll.view` |
| Payroll Management | Accounting & GL Sync | `/hr/payroll/accounting-sync` | `hrm.payrolls.manage` |
| Payroll Management | Payroll Billing | `/hr/payroll/billing` | `hrm.payrolls.manage` |
| Payroll Management | Payroll Setup | `/hr/payroll/setup` | `hrm.payrolls.manage` |
| Payroll Management | Payroll Settings | `/hr/payroll/settings` | `hrm.payrolls.manage` |
| Benefits & Compliance | Benefits, Insurance & ESOP | `/hr/benefits` | Add-on: `benefits-admin` |
| Benefits & Compliance | POSH & Statutory Calendar | `/hr/compliance/posh-calendar` | Add-on: `posh-compliance` |
| Benefits & Compliance | Contract Labour (CLRA) | `/hr/compliance/clra` | Add-on: `clra-management` |
| Benefits & Compliance | Plant Operations | `/hr/plant-operations` | Add-on: `plant-operations` |
| Assets Management | Assets Register | `/hr/assets` | `hrm.assets.view` |
| Assets Management | Asset Types | `/hr/assets/types` | `hrm.assets.manage` |
| Assets Management | Asset Depreciation | `/hr/assets/depreciation` | `hrm.assets.view` |
| Assets Management | Requests & Maintenance | `/hr/assets/requests-maintenance` | `hrm.assets.approve` |

---

## 6. COMMUNICATION & DOCUMENTS

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| Meetings & Video | Meetings | `/hr/meetings` | `hrm.meetings.view` |
| Meetings & Video | Action Items | `/hr/meetings/action-items` | `hrm.meetings.view` |
| Meetings & Video | Meeting Rooms | `/hr/meetings/rooms` | `hrm.meetings.manage` |
| Meetings & Video | Meeting Types | `/hr/meetings/types` | `hrm.meetings.manage` |
| Meetings & Video | Zoom Meetings | `/hr/zoom-meetings` | `hrm.meetings.view` |
| Documents & Contracts | HR Documents Vault | `/hr/documents` | `hrm.hrm-documents.view` |
| Documents & Contracts | Document Categories | `/hr/documents/categories` | `hrm.hrm-documents.manage` |
| Documents & Contracts | Document Compliance | `/hr/documents/compliance` | `hrm.hrm-documents.view` |
| Documents & Contracts | Employee Contracts | `/hr/documents/contracts` | `hrm.contracts.view` |
| Documents & Contracts | Contract Templates | `/hr/documents/contract-templates` | `hrm.contracts.manage` |
| Documents & Contracts | HR Letters & Requests | `/hr/documents/letters` | `hrm.hrm-documents.view` |
| Documents & Contracts | Document Templates | `/hr/documents/templates` | `hrm.hrm-documents.manage` |
| Documents & Contracts | Acknowledgements | `/hr/documents/acknowledgements` | `hrm.acknowledgments.view` |
| Files & HR Bot | File Manager | `/hr/files` | `hrm.hrm-documents.view` |
| Files & HR Bot | WhatsApp HR Bot | `/hr/communications/whatsapp-bot` | Add-on: `whatsapp-ess-bot` |

---

## 7. REPORTS, ANALYTICS & AI

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| HR Reports | Headcount & Attrition Report | `/hr/reports/headcount` | `hrm.reports.view` |
| HR Reports | Attrition Analysis Report | `/hr/reports/attrition` | `hrm.reports.view` |
| HR Reports | Attendance Report | `/hr/reports/attendance` | `hrm.reports.view` |
| HR Reports | Leave Report | `/hr/reports/leave` | `hrm.reports.view` |
| HR Reports | Payroll Report | `/hr/reports/payroll` | `hrm.reports.view` |
| HR Reports | Performance Report | `/hr/reports/performance` | `hrm.reports.view` |
| HR Reports | Recruitment Report | `/hr/reports/recruitment` | `hrm.reports.view` |
| HR Reports | Training & LMS Report | `/hr/reports/training` | `hrm.reports.view` |
| HR Reports | Statutory Report | `/hr/reports/statutory` | `hrm.reports.view` |
| HR Reports | Custom Reports | `/hr/reports/custom` | `hrm.reports.view` |
| — | People Analytics & AI Copilot | `/hr/analytics/people-ai` | Add-on: `people-analytics-ai` |
| — | AI Agent Governance & Undo | `/hr/ai-agents` | `hrm.analytics.view` |

---

## 8. HR & SYSTEM SETTINGS

| Submenu / Group | Page Name | Page Link | Notes / Gating |
| :--- | :--- | :--- | :--- |
| — | HR Settings Hub | `/hr/settings` | `hrm.hr-settings.view` |
| — | HR Policies | `/hr/settings/hr-policies` | `hrm.company-policies.view` |
| — | Reminder Automation | `/hr/settings/reminders` | `hrm.hr-settings.manage` |
| — | Enterprise Integrations Hub | `/hr/integrations/enterprise` | Add-on: `enterprise-integrations` |
| — | My Profile | `/hr/profile` | `hrm.dashboard.view` *(skipped in Tenant embed)* |
