# 10 — SIDEBAR & PAGE ARCHITECTURE GAP ANALYSIS (PHASE 6)

> **Audit Rule Compliance:** Per Phase 6 instructions, no existing sidebar configuration files were modified. The existing navigation was extracted as-is (documented in `02_ROUTE_AND_SIDEBAR_INVENTORY.md` and `SIDEBAR_COMPARISON.csv`), audited against 20 Indian and global HRMS architectures, and paired below with a standalone Recommended Enterprise HRMS Sidebar Blueprint.

---

## 1. Existing Sidebar Architecture Assessment

MasterHRMS underwent a "Phase 2 Hub Consolidation" that reduced the HR sidebar from 176 flat links down to **38 hub links across 9 sections** (`CMS/src/nav/hr-sidebar.ts`) and the Employee ESS sidebar from 112 links down to **22 hub links across 6 sections** (`CMS/src/nav/employee-sidebar.ts`), while keeping **194 routed links across 11 sections** in the Tenant Workspace sidebar (`CMS/src/nav/tenant-sidebar.ts`).

### Verified Strengths
1. **Zero Broken Sidebar Links (`0 / 327`)**: Every single live sidebar route across all 6 portals resolves to a valid Next.js `page.tsx` route.
2. **Strict `/me/*` ESS Namespace Isolation**: `CMS/src/nav/employee-sidebar.ts` enforces 100% `/me/*` paths for individual contributors and gates `/me/team` behind `managerOnly: true` (`hasDirectReports || hasManagerDelegation`).
3. **Zero-Break URL Backward Compatibility**: `CMS/next.config.ts` defines `407` HTTP redirect rules so legacy bookmarked URLs (e.g., `/hr/leave/applications`) land cleanly on `/hr/leave?tab=applications`.

---

## 2. Verified Navigation & Page Architecture Gaps

### GAP-NAV-01 (P1): Expenses, Travel Reimbursements & Claims Missing from HR Sidebar (`/hr/*`) and ESS Sidebar (`/me/*`)
- **Evidence:** Inspecting `CMS/src/nav/hr-sidebar.ts` (all 38 items) and `CMS/src/nav/employee-sidebar.ts` (all 22 items) confirms there is **no Expense & Travel Claims menu item** in the HR Sidebar or top-level ESS Sidebar. `/expenses` and `/expense-category` exist exclusively under `TENANT_SIDEBAR_SECTIONS` -> `Finance & Accounting` (`CMS/src/nav/tenant-sidebar.ts:331-332`), while trips live under `/hr/lifecycle?tab=trips` and reimbursements are tucked inside `/hr/payroll/people?tab=claims-loans-ewa`.
- **Competitor Benchmark:** Keka, Darwinbox, greytHR, Zoho People, HROne, BambooHR, Rippling, HiBob, Personio, and Deel all expose **Expenses & Travel** as a first-class HR & ESS module tightly linked to payroll reimbursement payout.

### GAP-NAV-02 (P1): Co-Mingling of Non-HRMS Retail/POS/Inventory/ERP Menus in Tenant Workspace Sidebar (194 Links)
- **Evidence:** `CMS/src/nav/tenant-sidebar.ts` renders **194 leaf links** in a single scrolling vertical rail combining *POS v2 Terminal*, *Barcode Print*, *Batches & Expiry*, *WooCommerce/Shopify Sync*, *Double-Entry Trial Balance*, *Healthcare/Hospitality/Fleet Verticals*, and *HR & People*.
- **UX & Hick's Law Violation:** Violates Rule 5 (Grouping Lists Over 7 Items — `Accounting` alone has 15 children under one node at `tenant-sidebar.ts:329-352`) and Hick's Law. Enterprise platforms (Zoho, Rippling, Odoo, SAP) isolate distinct product suites behind an **App/Suite Switcher** (e.g., *HRMS Suite* vs *Finance & Books* vs *Retail POS* vs *CRM*) rather than mixing 194 links in one sidebar.

### GAP-NAV-03 (P1): Core Enterprise Organization & Workforce Sub-Functions Hidden or Absent from Navigation
- **Missing Parent/Submenus in HR Portal (`CMS/src/nav/hr-sidebar.ts`):**
  1. **Legal Entities / Multi-Company Tax Registrations** (PAN/TAN/PF/ESI/PT/LWF per entity) — missing under `Organization Hub`.
  2. **Business Units, Divisions & Cost Centres** — missing under `Organization Hub`.
  3. **Position Management / Approved Headcount Slots** — missing under `Organization Hub`.
  4. **Shift Roster & Rotation Matrix Planner** — `/hr/attendance/setup` hides shifts as a settings tab rather than providing an operational weekly/monthly **Shift Roster** menu under Workforce Management.
  5. **Dedicated Preboarding & Onboarding Center** — hidden as tab #5 inside `/hr/recruitment?tab=onboarding` and duplicated as `/hr/recruitment/preboarding` in `CMS/src/nav/tenant-addons.ts:22`, obscuring day-1 readiness tracking once hiring closes.
  6. **Dedicated Exit & Full-and-Final Offboarding Hub** — buried inside `/hr/lifecycle` alongside *Awards*, *Trips*, *Warnings*, and *Promotions*, whereas F&F calculation lives separately under `/hr/payroll?tab=fnf`.

### GAP-NAV-04 (P2): Duplicate Route Collision in Common Shared Apps (`CMS/src/nav/common-apps.ts`)
- **Evidence:** In `CMS/src/nav/common-apps.ts:209-250`, `app-todo-list` (*"Task List"*) maps `hr: "/hr/todo"` and `app-todo-team` (*"Team Tasks"*) maps `default: "/hr/todo"`.
- **Impact:** In the HR Portal, `resolveCommonAppsForContext()` (`common-apps.ts:363`) silently drops *"Team Tasks"* because `seenPaths.has("/hr/todo")` collides! Meanwhile, in the Tenant Portal, *"Task List"* points to `/tenant/todo` while *"Team Tasks"* jumps cross-portal to `/hr/todo`, switching the user's active portal context unexpectedly.

### GAP-NAV-05 (P2): Project Management Injected Inside HR Portal Sidebar (`hr-sidebar.ts:55-68`)
- **Evidence:** Section 2 of `CMS/src/nav/hr-sidebar.ts` places *Project & Team Delivery* (`/projects`, `/milestones`, `/project-report`) ahead of *Workforce Management* (Employees, Attendance, Leave)!
- **Impact:** Violates Serial Position Priority (Rule 8): HR Administrators open the HR Portal primarily for Employees, Attendance, Leave, Payroll, and Recruitment—not general project milestones.

### GAP-NAV-06 (P2): 27 Dead Shadowed `page.tsx` Files & 2 Legacy Navigation Registries Left in Codebase
- **Evidence:**
  1. `27` `page.tsx` files totaling **4,200+ lines of dead code** (e.g., `hr/payroll/variable-inputs/page.tsx` [1,202 LOC], `hr/payroll/command-hub/page.tsx` [794 LOC], `me/team/hub/page.tsx` [685 LOC]) remain on disk despite `CMS/next.config.ts` redirecting their routes elsewhere.
  2. `CMS/src/nav/registry.ts` (1,971 LOC) and `CMS/src/lib/navigation-registry.ts` (2,270 LOC) contain obsolete pre-Phase-2 sidebar hierarchies with routes that now 307-redirect, creating maintenance confusion and bundle bloat if imported.

### GAP-NAV-07 (P2): Missing Dedicated Role Portals / Views for Payroll Admin, Recruiter & Reporting Manager
- **Evidence:** `WorkspaceRoleSwitcher` supports switching between Tenant Admin, HR, and Employee (`/me/*`), but **Reporting Managers** only get a single `/me/team` link + `/me/approvals` inside the Employee sidebar (lacking dedicated *Team Attendance*, *Team Shift Roster*, *Team Leave Calendar*, *Team Goals/Appraisals*, and *Team Requisitions* submenus), while **Payroll Admins** and **Recruiters** share the broad HR sidebar with coarse fallback logic (`hr-sidebar.ts:273-290` grants all HR prefixes if `isHrAdmin && permissions.length === 0`).

---

## 3. Recommended Enterprise HRMS Sidebar Architecture (Target Blueprint)

The blueprint below separates non-HRMS ERP suites into a **Top-Bar Suite Switcher** (`HRMS` | `Payroll & Finance` | `Projects` | `CRM & Sales` | `POS & Inventory` | `Workspace Admin`) and organizes the **HRMS Admin**, **Manager**, and **Employee ESS** sidebars to match Keka, Darwinbox, Rippling, Workday, and HiBob standards (max 6–7 items per group, serial-position prioritized):

### A. Recommended HR & People Operations Sidebar (`/hr/*`)

1. **Overview**
   - HR Command Dashboard (`/hr/dashboard`)
   - Approvals & Requests Inbox (`/hr/approvals`) — *Leave, Attendance, Profile Changes, Offers, Expenses, Exit*
   - Organization Calendar (`/hr/calendar`)
2. **Organization & Directory**
   - Employee Directory & 360 Profiles (`/hr/employees`)
   - Organization Chart (`/hr/organization?tab=org-chart`)
   - Legal Entities & Statutory Registrations (`/hr/organization?tab=legal-entities`) *[NEW]*
   - Branches & Work Locations (`/hr/organization?tab=branches`)
   - Departments, Business Units & Cost Centres (`/hr/organization?tab=departments`) *[ENHANCED]*
   - Designations, Job Grades & Positions (`/hr/organization?tab=designations`) *[ENHANCED]*
3. **Time, Attendance & Shifts**
   - Daily & Monthly Attendance (`/hr/attendance`)
   - Shift Roster & Rotation Planner (`/hr/attendance/roster`) *[PROMOTED]*
   - Regularisations, Overtime & WFH (`/hr/attendance?tab=regularizations`)
   - Biometric Devices, Geo-Fence & Kiosk (`/hr/attendance/setup`)
   - Field Workforce Tracking (`/hr/field`)
   - Leave Applications & Balances (`/hr/leave`)
   - Holiday Calendars & Leave Policies (`/hr/leave/setup`)
4. **Hiring & Onboarding**
   - Job Requisitions & Position Approvals (`/hr/recruitment?tab=requisitions`) *[NEW]*
   - Job Postings & Career Portal (`/hr/recruitment?tab=jobs`)
   - Candidates & Interview Pipeline (`/hr/recruitment?tab=candidates`)
   - Offers & Digital Letters (`/hr/recruitment?tab=offers`)
   - Preboarding, KYC & BGV (`/hr/onboarding/preboarding`) *[PROMOTED]*
   - New Hire Onboarding & Checklists (`/hr/onboarding`) *[PROMOTED]*
5. **Payroll, Tax & Expenses**
   - Payroll Run Wizard & Locks (`/hr/payroll`)
   - Salary Structures, Revisions & Arrears (`/hr/payroll/people`)
   - Loans, Salary Advances & EWA (`/hr/payroll/loans`) *[PROMOTED]*
   - Expenses, Travel & Reimbursements (`/hr/expenses`) *[ADDED TO HR]*
   - Indian Statutory Filings (PF, ESI, PT, LWF, TDS 24Q, Form 16) (`/hr/payroll/compliance`)
   - Tax Declarations & POI Verification Queue (`/hr/payroll/poi-verification`) *[NEW]*
   - Bank Disbursements & GL Accounting Sync (`/hr/payroll/settings`)
6. **Talent, Learning & Culture**
   - Goals, OKRs & KRA/KPIs (`/hr/performance?tab=goals`)
   - Appraisal Cycles, 360 Reviews & Calibration (`/hr/performance?tab=cycles`)
   - PIP & Succession Planning (`/hr/performance?tab=pip-succession`)
   - Learning & LMS Courses (`/hr/training`)
   - Announcements, Surveys, Rewards & Recognition (`/hr/engagement`)
7. **Operations, Compliance & Exit**
   - Probation & Confirmation Tracker (`/hr/lifecycle?tab=probation`) *[PROMOTED]*
   - Transfers, Promotions & Letters (`/hr/lifecycle?tab=transfers-promotions`)
   - IT & Physical Asset Management (`/hr/assets`)
   - Employee Documents & E-Sign Vault (`/hr/documents`)
   - HR Helpdesk, Grievance & POSH / CLRA Compliance (`/hr/helpdesk` & `/hr/compliance`)
   - Exit, Clearances, F&F & Alumni (`/hr/exit`) *[DEDICATED HUB]*
8. **Analytics & HR Configuration**
   - Standard & Statutory Reports (`/hr/reports`)
   - Custom Report Builder & Scheduled Exports (`/hr/reports?tab=custom`)
   - People Analytics & AI Insights (`/hr/analytics`)
   - HR Policies, Approval Workflows & Settings (`/hr/settings`)

### B. Recommended Employee & Manager Self-Service Sidebar (`/me/*`)

1. **My Workspace**
   - My Dashboard & Quick Punch (`/me/dashboard`)
   - Action Inbox & Approvals (`/me/approvals`)
   - Workspace Apps: Chat, Calendar, Tasks, Mail
2. **My Time & Leave**
   - My Attendance, Shift & Regularisation (`/me/attendance`)
   - My Leave, Comp-Off & Holidays (`/me/leave`)
   - Timesheets (`/me/attendance?tab=timesheet`)
3. **My Pay, Tax & Claims**
   - Payslips & Salary Structure (`/me/payroll?tab=payslips`)
   - Income Tax Planner, Regime & Investment Proofs (POI) (`/me/payroll?tab=tax`)
   - Expenses & Travel Claims (`/me/expenses`) *[PROMOTED]*
   - Loans, Advances & Flexible Benefits (`/me/payroll?tab=claims-loans`)
   - Form 16 & Statutory Statements (`/me/payroll?tab=benefits-statutory`)
4. **My Growth & Requests**
   - Goals, Self-Review & Feedback (`/me/performance`)
   - My Learning & Certifications (`/me/training`)
   - My Documents, Letters & Policies (`/me/documents`)
   - My Custody Assets (`/me/assets`)
   - Helpdesk, Confidential POSH & Grievance (`/me/helpdesk`)
   - Internal Jobs, Referrals & Career Lifecycle / Resignation (`/me/recruitment` & `/me/lifecycle`)
5. **My Team (Visible to Reporting & Functional Managers Only)**
   - Team Overview & Directory (`/me/team`)
   - Team Attendance, Shift Roster & Leave Calendar (`/me/team/attendance`) *[NEW]*
   - Team Goals, Appraisals & Probation Reviews (`/me/team/performance`) *[NEW]*
   - Hiring Requisitions & Interview Scorecards (`/me/team/hiring`) *[NEW]*
