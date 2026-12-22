# Competitive HRMS Benchmark Report #1: Keka HR vs MasterHRMS (2025–2026)

**Audit Track:** `BENCH-1` — Competitive Benchmarking & Workflow Simplification  
**Date:** 2026-12-22  
**Benchmark Competitor:** **Keka HR** (India's benchmark modern HRMS, Payroll & People Platform — SMB to Mid-Market/Enterprise)  
**Target System Audited:** **MasterHRMS** (`C:\Users\TSV Global Solutions\Documents\hrms`)  
**Evidence Basis:** Direct code audit of MasterHRMS navigation manifests (`CMS/src/nav/hr-sidebar.ts`, `employee-sidebar.ts`, `tenant-sidebar.ts`), actual workspace route inventory (625 `page.tsx` files: `221` `/hr/*`, `102` `/me/*`, `33` `/tenant/*`), key workflow implementations (`hr/payroll/*`, `hr/employees/*`, `hr/recruitment/*`, `hr/attendance/*`, `hr/leave/*`, `hr/lifecycle/*`, `hr/settings/*`, `tenant/settings/*`, `me/*`), and live 2025–2026 Keka HR product/UX documentation and user reviews.

---

## Executive Summary

**Why Keka HR is the single most relevant UX benchmark for MasterHRMS:**  
Both Keka HR and MasterHRMS target India-centric and globalizing businesses requiring deep Indian statutory payroll compliance (EPF, ESIC, multi-state PT, TDS/Form 16, 4 Labour Codes), flexible shift/attendance tracking, full-lifecycle HR, and modern Employee Self-Service (ESS). However, their **Information Architecture (IA)** and **workflow ergonomics** sit at opposite ends of the complexity spectrum:

| Dimension | Keka HR (2025–2026 Benchmark) | MasterHRMS (Current Implemented State) | UX / Efficiency Verdict |
| --- | --- | --- | --- |
| **Navigation Footprint** | **9–11 top-level left-rail icon modules** (`Home`, `Me`, `Inbox`, `My Team`, `My Finances`, `Org`, `Time Attend`, `Payroll`, `Hire`, `Performance`, `Global Settings`) + horizontal top tabs + sub-tabs | **625 total workspace pages** (`221` `/hr/*`, `102` `/me/*`, `33` `/tenant/*`); **176** HR sidebar links, **87** ESS sidebar links, **375** Tenant sidebar links | **Keka wins decisively** — ~80% less navigation clutter & cognitive load |
| **Monthly Payroll Execution** | **1 unified 6-step guided wizard** (`Payroll → Run Payroll`) with inline *"Review & Fix"* guided error modal, variance check, maker-checker lock & 1-click bank payout | **40 `/hr/payroll/*` pages** (35 HR sidebar items), **3 overlapping entry hubs** (`/hr/payroll/dashboard`, `/hr/payroll`, `/hr/payroll/command-hub`) & **2 competing run engines/APIs** (`/api/payroll/cycles` 16-stage vs `/api/v1/hr/payroll/runs` Paydesk) | **Keka wins decisively** — MasterHRMS has critical dual-engine confusion & 3x clicks |
| **Employee Onboarding** | Candidate-driven **Pre-boarding Portal** + parallel cross-dept **Day-1 Readiness Checklists** (IT/Admin/Finance/Manager) + auto-policy assignment by Entity/Location/Grade | Split across **6 separate routes**: manual 2,142-line 5-step HR wizard (`/hr/employees/new`) + 5 routes buried under `Recruitment (ATS)` (`/onboarding`, `/candidate-onboarding`, `/preboarding` add-on gated, `/onboarding-checklists`, `/check-items`) | **Keka wins decisively** — shifts data entry to new hire & eliminates 6-page sprawl |
| **Attendance & Leave** | Cohesive **4-layer Time Engine** (`Capture Scheme → Tracking Policy → Penalisation Policy → Shift/Leave Plans → Auto LOP Bridge`) + inline team conflict view in Apply Leave drawer | **17 HR Attendance pages** + **6 HR Leave pages** + **15 ESS Attendance/Leave pages** (with route duplicates `/hr/attendance`=`/records`, `/timesheet` vs `/timesheets`); balance, apply & team calendar split across 3 ESS pages | **Keka wins on IA & policy cohesion** — MasterHRMS has strong leave dry-run validation but fragmented UX |
| **Settings & Masters IA** | **Global Settings** (Explicit + Implicit Roles, Entity Visibility, Integrations) + in-module `Settings` horizontal tabs; zero standalone master pages in sidebar | Settings split across **6+ hubs & 40+ single-master pages** (`/tenant/settings`, `/tenant/hrm-setup`, `/hr/settings` 3,073-line overlap, `/hr/payroll/setup`, `/hr/payroll/settings`, `/hr/organization/*` 14 pages, `/hr/recruitment/*` 7 master pages) | **Keka wins decisively** — MasterHRMS suffers from severe settings duplication |
| **ESS & Manager UX** | Clean 5-pillar ESS (`Home`, `Me`, `Inbox`, `My Team`, `My Finances`) + Slack/Teams interactive approval bots + FBP declaration/claims | **102 `/me/*` pages** with duplicated surfaces (`/me/awards` vs `/me/lifecycle/awards`, `/me/profile` vs `/me/account`, `/me/approvals` vs `/me/team/hub`) and admin-like asset valuation pages in ESS | **Keka wins on simplicity** — MasterHRMS has strong AI Payslip Explainability & WhatsApp Bot, but heavy ESS sprawl |
| **Exit & F&F Settlement** | Unified `Org → Exits` (**Task Templates** with relative LWD triggers + Owner vs Approver + mandatory attachments) + `Payroll → F&F` with **Provisional Statement** & **Additional Settlements** | Split across **6 HR routes** (`resignations`, `notice-period`, `terminations`, `exits`, `exit-intelligence`, `payroll/final-pay`) + 2 ESS routes | **Keka wins** on unified workflow & post-F&F adjustment handling |

### Top 3 Critical Gaps in MasterHRMS vs Keka HR
1. **Dual-Engine, 40-Page Payroll Sprawl:** MasterHRMS forces HR/Finance to navigate 35 sidebar links, 3 entry dashboards (`/hr/payroll`, `/hr/payroll/dashboard`, `/hr/payroll/command-hub`), and 2 disconnected payroll run backends (`/api/payroll/cycles` 16-stage lifecycle — with a hardcoded `Oct 2026` default in `command-hub/page.tsx:53` — vs `/api/v1/hr/payroll/runs` Paydesk), plus 3 separate payroll settings pages.
2. **Severe Navigation & Settings Fragmentation (625 Pages / 176 HR Links / 87 ESS Links):** MasterHRMS allocates full sidebar routes to individual lookup tables (`job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`, `award-types`, `document-types`, `asset-types`, `training-types`, `meeting-types`, `meeting-rooms`), duplicates core settings across `/tenant/settings`, `/tenant/hrm-setup`, and `/hr/settings`, and duplicates ESS destinations (`/me/approvals` vs `/me/team/hub`, `/me/profile` vs `/me/account`, `/me/awards` vs `/me/lifecycle/awards`).
3. **Disconnected Onboarding, Missing Inline Leave Conflict Preview & No Guided Payroll Error-Fix Loop:** Onboarding is detached from employee creation and buried under Recruitment (5 separate routes); employees cannot see *"Who else on my team is on leave"* inside the Apply Leave modal; and payroll error blocking lacks Keka's grouped *"Review & Fix"* modal with deep-links straight to the missing PAN/IFSC/UAN/Bank field.

### Top 3 Highest-ROI Upgrade Wins to Adopt from Keka HR
1. **Unify Payroll into One 5-Step Guided Run Wizard + Single Settings Hub:** Retire the competing dual-engine UX into **one canonical Payroll Run Wizard** (1. Attendance/Leave Sync → 2. Joinees/Exits/F&F → 3. Revisions/Variables/Reimbursements → 4. Guided Error-Fix & MoM Variance Preview → 5. Dual-Approve, Lock & 1-Click Bank/ECR Release), collapsing 40 payroll pages into **~6 tabbed hubs**.
2. **Adopt Keka's 2-Level IA (Icon Rail + Top Horizontal Tabs + In-Module Settings):** Consolidate 176 HR sidebar items into **9 clean domain hubs**, move all 30+ single-master/lookup pages into tabbed `Settings` views inside each domain, and merge `/tenant/settings` + `/tenant/hrm-setup` + `/hr/settings` into one unified Global Settings architecture with **Implicit Roles** (Reporting Manager, Department Head, Business Unit Head).
3. **Candidate-Driven Pre-boarding & Unified 5-Tab ESS:** Make candidate self-onboarding (currently add-on gated at `/hr/recruitment/preboarding`) the default entry to employee creation with auto-policy assignment (Shift + Leave + Attendance + Pay Group by Location/Grade), and shrink Employee ESS from 87 sidebar links to **5 clean pillars** (`Home`, `Me`, `Inbox`, `My Team`, `My Finances`) with inline team-calendar leave conflict previews and FBP declarations.

---

## Where MasterHRMS Already Matches or Beats Keka HR (Preserve These Strengths!)

Before adopting Keka's patterns, MasterHRMS should **explicitly preserve** areas where its implemented codebase already matches or outperforms Keka HR:

1. **AI Payslip Explainability & Month Highlights (`CMS/src/app/(workspace)/me/payroll/payslips/page.tsx`):** MasterHRMS's ESS payslip experience includes Paydesk explainability strips, bonus/revision delta tags (`Revision +X%`), and quick AI prompts (*"Why did my income tax change this month?"*) — more proactive than Keka's standard static PDF/YTD breakdown.
2. **Server-Side Leave Dry-Run Engine (`CMS/src/app/(workspace)/me/leave/applications/page.tsx`):** Before submission, MasterHRMS calls `POST /api/v1/me/leave/applications/dry-run` to validate policy rules, half-day eligibility, and exact day deductions in real time.
3. **All-India Statutory Registry & Official Gazette Ingestion (`CMS/src/app/(workspace)/hr/payroll/settings/page.tsx`):** MasterHRMS's versioned State/UT statutory rule registry (`EPF`, `ESIC`, `PT`, `LWF` with notification refs, effective dates, and built-in simulator) plus `POSH` & `CLRA` compliance modules go deeper than Keka's out-of-the-box statutory transparency.
4. **Native India e-KYC Stack in Pre-boarding (`CMS/src/app/(workspace)/hr/recruitment/preboarding/page.tsx`):** Built-in Aadhaar e-KYC (DigiLocker), PAN verification (ITD), IMPS Bank Penny-Drop, and EPFO UAN lookup are enterprise-grade — they just need to be **un-siloed** from an add-on-gated Recruitment subpage and integrated directly into standard onboarding.
5. **Earned Wage Access (EWA), WhatsApp HR Bot & Full ERP/Accounting Suite:** Keka relies on third-party webhooks/middleware (n8n/Interakt) for WhatsApp and external accounting sync (Tally/QuickBooks), whereas MasterHRMS natively bundles WhatsApp HR Bot (`/hr/communications/whatsapp-bot`), EWA (`/hr/payroll/ewa`), and integrated Double-Entry Accounting / Projects / CRM.
6. **Flexible Custom Reporting & Audit Trail:** G2/Capterra reviewers consistently criticize Keka for rigid custom report builders; MasterHRMS's `/hr/reports/custom`, `/smart-reports`, and explicit audit-reason gate for revealing employee compensation (`/hr/employees/[id]/page.tsx`) are genuine enterprise differentiators.

---

## Domain-by-Domain Deep-Dive Comparison

### Domain 1: Employee Onboarding & Core Directory

#### How Keka HR Executes This (2025–2026)
- **Zero-Friction Offer-to-Preboarding Handoff:** Accepting an offer in `Keka Hire` automatically provisions a branded **Candidate Pre-boarding Portal** before Day 1. Candidates fill their own personal info, family/emergency contacts, bank account/IFSC, PAN/Aadhaar/UAN, upload KYC documents, and acknowledge company policies.
- **Parallel Multi-Department Day-1 Readiness Checklists:** Onboarding checklists separate **Candidate Tasks** (external) from **Internal Readiness Tasks** routed automatically to IT (laptop/email provisioning), Admin (access card/desk), Finance (bank penny-drop & payroll group mapping), and Hiring Manager (buddy assignment & 30-60-90 plan), with sequential triggers and automatic nudges.
- **Granular Org Hierarchy & Auto-Policy Inheritance:** Keka models **Legal Entity → Business Unit → Location → Department → Cost Center → Job Level/Grade**. Assigning a new hire to a Location + Grade automatically attaches their **Leave Plan, Shift Plan, Attendance Capture Scheme, Holiday Calendar, and Pay Group** — eliminating repetitive manual dropdown selection.
- **Unified Employee Profile (`About | Job | Profile | Finances | Assets | Documents`):** Clean 6-tab horizontal profile with card-based inline editing and a live employment timeline (promotions, transfers, salary revisions).
- **Interactive Org Chart with Workforce Planning:** Auto-synced from HRIS, displays both **solid-line** (reporting) and **dotted-line** (matrix/project) managers, **Span of Control** indicators, and **Open Headcount Placeholders** linked to active requisitions.

#### How MasterHRMS Currently Executes This (Verified in Code)
- **Fragmented 6-Route Onboarding Landscape:**
  - `/hr/employees/new` (`CMS/src/app/(workspace)/hr/employees/new/page.tsx`, 2,142 lines): A **5-step HR-only manual form** (`Personal → Employment → Contact → Banking → Documents`). HR must manually type personal address, district, pincode, blood group, marital status, emergency contacts, bank details, and upload employee documents!
  - `/hr/employees/import`: Bulk CSV/Excel import.
  - Buried inside `Recruitment (ATS)` (`CMS/src/nav/hr-sidebar.ts:138-142`):
    1. `/hr/recruitment/onboarding` (literally a 7-line wrapper re-exporting `candidate-onboarding/page.tsx`!)
    2. `/hr/recruitment/candidate-onboarding`
    3. `/hr/recruitment/preboarding` (has DigiLocker Aadhaar, PAN, Penny-Drop, UAN, BGV & tokenized candidate link — **but gated behind `addonSlug: "preboarding-bgv"`!**)
    4. `/hr/recruitment/onboarding-checklists` (dedicated sidebar page)
    5. `/hr/recruitment/check-items` (another dedicated sidebar page just for checklist items!)
- **Heavy Monolithic Directory & 360 Profile:** `/hr/employees` (2,131 lines) and `/hr/employees/[id]` (3,846 lines) are rich but heavy mega-files; Organization masters are scattered across **14 separate sidebar routes** under `/hr/organization/*` (`branches`, `departments`, `designations`, `manager-changes`, `holidays`, `announcements`, `suggestions`, `document-types`, `award-types`, `certificate-templates`, `certificate-branding`, `career-page-seo`, `structure`, root).
- **Org Chart Gaps:** `/hr/organization` and `/me/organization/structure` show reporting hierarchy, but lack Keka's **dotted-line matrix reporting**, **span-of-control alerts**, and **open approved requisition placeholders** directly on the org tree.

#### Side-by-Side Comparison: Onboarding & Core Directory

| Workflow Step / Capability | Keka HR | MasterHRMS (Actual) | Gap & Impact |
| --- | --- | --- | --- |
| **Add / Onboard New Employee (HR effort)** | **3 clicks** (`Invite to Pre-board` with Name, Email, DOJ, Location, Dept, Grade, CTC); candidate self-fills 80% of data | **5-step, ~45-field manual HR wizard** (`/hr/employees/new`) OR navigate to Recruitment → Pre-boarding (if add-on unlocked) | **High friction:** 5x–8x more HR manual typing; duplicate onboarding flows confuse admins |
| **Candidate Pre-boarding Portal** | Standard core capability triggered directly on offer acceptance | Add-on gated (`preboarding-bgv`) under `/hr/recruitment/preboarding`, detached from `/hr/employees/new` | **Critical UX gap:** Best onboarding capability is hidden behind an add-on & separate menu |
| **Auto-Policy Assignment on Hire** | Automatic via Legal Entity / Location / Grade / Worker Type rules | HR must manually pick `branchId`, `departmentId`, `designationId`, `shiftId`, `attendancePolicyId` in Step 2 of `/hr/employees/new` | **Error-prone:** Easy to forget leave plan, shift, or holiday calendar mapping |
| **Cross-Dept Onboarding Checklists** | Single `Onboarding → Tasks` tab (Candidate + IT + Finance + Manager + auto-nudges) | **5 separate sidebar routes** (`onboarding`, `candidate-onboarding`, `preboarding`, `onboarding-checklists`, `check-items`) | **Page sprawl:** Setting up one checklist requires hopping across 2 separate config pages |
| **Multi-Entity Org Architecture** | Legal Entity → Business Unit → Location → Department → Grade/Level | Branch → Department → Designation (14 separate `/hr/organization/*` sidebar pages) | **Enterprise gap:** Missing first-class Legal Entity / Business Unit / Grade policy scoping |
| **Org Chart Intelligence** | Solid + dotted lines, span of control, open requisition placeholders | Single solid-line reporting tree | **Medium gap:** Limits HRBP headcount & matrix-team planning |

#### Concrete Upgrade Pattern for MasterHRMS
1. **Unify Onboarding into `/hr/employees` (Tab: `Onboarding`):** Remove all 5 onboarding pages from `Recruitment (ATS)`. Merge `onboarding`, `candidate-onboarding`, `preboarding`, `onboarding-checklists`, and `check-items` into **one tabbed Onboarding Hub** (`Active Onboarding | Pre-boarding & KYC | Checklist Templates`).
2. **Add "Quick Invite (Self-Onboard)" Mode to Add Employee:** On `/hr/employees`, split `+ Add Employee` into a 2-option modal: **(A) Quick Invite Candidate** (6 fields: Name, Email, DOJ, Department/Location, Role, CTC → emails tokenized self-onboarding link where employee enters Personal/Contact/Banking/KYC) vs **(B) Direct Quick Create** (compact 1-page form with smart defaults, collapsing the 5-step wizard).
3. **Policy Auto-Assignment Profiles:** Create **Onboarding Policy Presets** per Branch/Department/Employment Type so selecting `Bengaluru + Full-Time` auto-populates Shift, Attendance Policy, Leave Policy, Holiday Calendar, and Salary Structure in 1 click.

---

### Domain 2: Attendance, Shifts & Leave Management

#### How Keka HR Executes This (2025–2026)
- **Clean 4-Layer Time Policy Engine:** Keka cleanly decouples time configuration inside `Time Attend → Settings`:
  1. **Attendance Capture Scheme** (Biometric 200+ device drivers, Web Clock-in, Mobile GPS/Geofence, IP Whitelist, Selfie, WFH/On-Duty permission).
  2. **Tracking Policy** (Grace periods, half-day/full-day effective hour thresholds, regularization lookback window & monthly caps).
  3. **Penalisation Policy** (Automated rules like *"3 late marks = 0.5 day LOP or leave deduction"*, with manager waiver/exemption audit logs).
  4. **Shift Plan & Weekly Off Plan** (Fixed, Rotational, Night/Cross-Midnight shifts, alternating Saturdays, visual color-coded drag/bulk roster calendar).
- **Direct Zero-Spreadsheet Payroll LOP Bridge:** Approved leaves excuse missing punches; unexcused shortfalls/late penalties automatically compute LOP days and flow directly into Payroll Step 1.
- **Consumer-Grade ESS Clock-In & Regularization:** Single `Me → Attendance` view with prominent **Clock In/Out** action, live effective-hours gauge, shift badge, color-coded 30-day heatmap log, and **inline 2-click Regularization** right from any anomalous row (no navigating to a separate regularization page!).
- **High-Clarity ESS Leave UX (`Me → Leave`):** Top-of-page **Leave Balance donut/pill cards** + 1-click **"Request Leave" slide-over drawer** featuring:
  - Dynamic working-day count excluding weekends/holidays
  - First-Half / Second-Half selector
  - **Built-in "Who's on Leave" Team Calendar conflict preview** inside the drawer itself
  - Mandatory attachment prompt (e.g., medical cert for Sick Leave > 3 days) & live approval chain preview.

#### How MasterHRMS Currently Executes This (Verified in Code)
- **Severe Route & Sidebar Fragmentation Across 38 Attendance/Leave Pages:**
  - **17 HR Attendance routes** (`CMS/src/nav/hr-sidebar.ts:91-110`): `Attendance Hub` (`/hr/attendance`, which is literally a 5-line alias to `/hr/attendance/records`!), `matrix`, `records`, `live`, `daily-reports`, `verification`, `smart`, `kiosk`, `timesheets` (plus duplicate route file `/hr/attendance/timesheet`!), `regularizations`, `overtime`, `wfh`, `shifts`, `shift-swaps`, `policies`, `devices`.
  - **6 HR Leave routes** (`CMS/src/nav/hr-sidebar.ts:112-122`): `Leave Hub` (`/hr/leave` — well-designed tabbed hub with `requests | types | policies | modules`), plus separate sidebar pages for `applications`, `balances`, `types`, `policies`, `encashment-compoff`.
  - **10 ESS Attendance routes** (`CMS/src/nav/employee-sidebar.ts:107-120`): `smart`, `records`, `requests`, `daily-report`, `timesheet`, `regularizations`, `wfh`, `shifts`, `shift-swaps`, `policies`!
  - **5 ESS Leave routes** (`CMS/src/nav/employee-sidebar.ts:122-130`): `applications`, `balance`, `team-calendar`, `encashment-compoff`, `policies`.
- **Disconnected Daily Employee Workflow:** An employee checking leave balance (`/me/leave/balance`), checking team overlap (`/me/leave/team-calendar`), and applying for leave (`/me/leave/applications`) must visit **3 separate pages**! Similarly, checking attendance logs (`/me/attendance/records`), regularizing a missed punch (`/me/attendance/regularizations`), requesting WFH (`/me/attendance/wfh`), and requesting a shift swap (`/me/attendance/shift-swaps`) are split across **4 separate sidebar items** instead of contextual actions on one unified Attendance calendar/log!
- **Positive Note:** MasterHRMS's `/me/dashboard` already has a live GPS clock-in/out timer and quick Apply Leave modal, and `/me/leave/applications` has a strong server-side dry-run policy validator (`POST /api/v1/me/leave/applications/dry-run`).

#### Side-by-Side Comparison: Attendance, Shifts & Leave

| Feature / Workflow | Keka HR | MasterHRMS (Actual) | Gap & Impact |
| --- | --- | --- | --- |
| **HR Time & Attendance Navigation** | **1 module (`Time Attend`)** with 5 top tabs (`Dashboard`, `Attendance Tracking`, `Leave`, `Shifts/Weekly Offs`, `Settings`) | **23 separate HR pages** (`17` Attendance + `6` Leave) across 22 sidebar links | **High sprawl:** Admins bounce across 16 attendance sub-routes to audit a single pay period |
| **Employee Regularization Flow** | Click anomalous day directly in `Me → Attendance` log → inline drawer (2 clicks) | Leave `/me/attendance/records` → open `/me/attendance/regularizations` → fill date manually (4–5 clicks) | **Unnecessary context-switching** & manual date re-entry |
| **Employee Apply Leave Context** | Single `Me → Leave` page shows balances + history; drawer shows **live team overlap calendar** | Balances, Apply, Team Calendar & Comp-Off split across **5 `/me/leave/*` pages**; no team overlap inside Apply modal | **Scheduling blindspot** & 3x page hops per leave request |
| **Penalisation & Late-Mark Rules** | Dedicated **Penalisation Policy** with automatic late-to-LOP/leave deduction + manager waiver workflow | Basic attendance policies (`/hr/attendance/policies`) without dedicated visual penalisation/waiver dashboard | **India market gap:** Indian SMBs/enterprises heavily rely on automated late-coming & missing-swipe penalisation |
| **Biometric Hardware Ecosystem** | 200+ biometric devices via universal driver + live sync status inside `Time Attend` | Split between `/hr/attendance/devices` (HR) and `/tenant/biometric-sync` (Tenant Admin add-on) | **Confusing split** between HR operational device list and Tenant sync configuration |

#### Concrete Upgrade Pattern for MasterHRMS
1. **Collapse 17 HR Attendance Pages → 2 Tabbed Hubs:**
   - `/hr/attendance` (`Live & Daily | Monthly Matrix | Records & Regularizations | WFH & Overtime | Shifts & Swaps | Timesheets`)
   - `/hr/attendance/settings` (or tab `Policies & Devices`: `Capture & Verification | Tracking & Penalisation | Shift Templates | Biometric Devices | Kiosk`). Delete duplicate `/hr/attendance/timesheet` and `/hr/attendance`→`/records` confusion.
2. **Collapse 10 ESS Attendance Pages → 1 Unified `/me/attendance` Hub** (`Logs & Clock-In | Requests (Regularization / WFH / Shift Swap) | Shift Schedule & Policy | Timesheet & Daily Report`), with **inline "Regularize" button directly on every missing/late row**.
3. **Collapse 5 ESS Leave Pages → 1 Unified `/me/leave` Hub** (`Summary & Balances | Requests & Comp-Off | Team Calendar | Policy`) and embed a **"Team Members Out on Selected Dates"** strip inside the Apply Leave modal alongside the existing `/dry-run` response!

---

### Domain 3: Payroll Execution (Step Count, Automation, Statutory Compliance, Error Checks & Payslip UX)

> **CRITICAL FINDING:** Payroll is the **#1 UX bottleneck and architectural liability** in MasterHRMS today, and the exact area where Keka HR built its market dominance in India.

#### How Keka HR Executes Monthly Payroll (2025–2026)
Keka treats monthly payroll as **one linear, guarded, exception-first 6-step wizard** inside `Payroll → Run Payroll`:
1. **Step 1 — Leave, Attendance & Daily Wages:** Auto-pulls frozen attendance, LOP days, and unpaid leave; highlights unapproved regularization/leave requests so HR can resolve or override them right inside Step 1.
2. **Step 2 — New Joinees & Exits:** Auto-lists prorated new hires and exiting employees (F&F queue); allows instant include/defer decisions.
3. **Step 3 — Bonus, Salary Revisions & Overtime:** Applies effective-dated revisions with automatic retroactive arrears calculation + bulk bonus/OT upload.
4. **Step 4 — Reimbursements, Ad-hoc Payments & Deductions:** Pulls approved expense/FBP claims + bulk Excel import for ad-hoc components.
5. **Step 5 — Salaries on Hold & Arrears:** Toggle hold status (auto-excludes from payout & statutory register with explicit warning) or release previously held salaries.
6. **Step 6 — Statutory Overrides, Guided Error-Fix & Finalize:**
   - **Pre-Lock Guided Error Banner (*"Review & Fix"* Modal):** Groups blocking issues *By Employee* or *By Error Type* (missing PAN, invalid IFSC, unverified penny-drop bank account, missing UAN, negative net pay), showing **Error Name + Error Details + Deep-Link "Fix Now"** directly to the employee's financial field.
   - **MoM Variance Check:** Flags spikes/drops vs last month with exact driver tags.
   - **Maker-Checker Lock & Instant Payout:** Lock → Approve → **Keka Pay / RazorpayX / ICICI / HDFC** direct bank payout + 1-click **EPFO ECR**, **ESIC challan**, **Multi-state PT**, **TDS 24Q**, and auto-published digital payslips + Form 16 (Part A/B with TRACES QR).
   - **4 Labour Codes Readiness (2025–2026):** Automatic 50% Basic-to-Gross wage validation warnings directly in salary structure setup and payroll runs.

#### How MasterHRMS Currently Executes Payroll (Verified in Code)
MasterHRMS currently exposes **40 dedicated `page.tsx` routes** under `/hr/payroll/*` (**35 sidebar links** in `hr-sidebar.ts:227-262`, **36 in `tenant-sidebar.ts`** including `/provident-fund`) — and worse, **two competing payroll execution engines**:

1. **Engine A — `/hr/payroll/command-hub`** (`CMS/src/app/(workspace)/hr/payroll/command-hub/page.tsx`):
   - Calls `/api/payroll/cycles` (`init → lock-attendance → calculate → variance → submit-review → approve → finalize`).
   - Describes an intimidating **"16-stage automated lifecycle"** (`Stage 1` through `Stage 16`).
   - **Verified Code Bug/Smell:** Lines 53–54 hardcode `const [selectedMonth, setSelectedMonth] = useState<number>(10); const [selectedYear, setSelectedYear] = useState<number>(2026);` instead of defaulting to the current calendar month!
2. **Engine B — `/hr/payroll/runs` & `/hr/payroll/runs/[id]`** (`CMS/src/app/(workspace)/hr/payroll/runs/page.tsx` & `[id]/page.tsx`, 1,306 + 2,111 lines):
   - Calls completely different APIs: `/api/v1/hr/payroll/runs`, `/api/v1/figma-suite/payroll/runs/*`, and `paydeskApi`.
   - Implements a richer Paydesk UI (YTD 12-month strip, Pre-payroll sync agent, MoM bridge variance drawer, override bonus/deduction/hold drawer, off-cycle exclusion, 2FA OTP approval drawer).
3. **Engine C / Entry Overlap — `/hr/payroll` ("Payroll Hub") & `/hr/payroll/dashboard` ("Payroll Home"):**
   - `/hr/payroll/page.tsx` calls yet another path (`GET /api/payroll/runs`) and shows a 5-stage timeline linking out to **both** `/hr/payroll/command-hub` ("Primary") AND `/hr/payroll/runs`!
   - Meanwhile `/hr/payroll/dashboard` renders `<PayrollDashboardView />` as a third landing screen!
4. **Triple-Duplicated Payroll Configuration:**
   - `/hr/settings` (`salary-settings` tab): DA%, HRA%, PF%, ESI%, PT, cutoff day, credit day, OT multiplier.
   - `/hr/payroll/setup` (`POST /api/hr/payroll/settings`): EPF ceiling/rate, ESIC ceiling/rate, cutoff day, bank format (`HDFC_CMS`), with a button *"Open Full All-India Settings Center"*.
   - `/hr/payroll/settings` (1,204 lines): 4-tab All-India Statutory Registry, Employer Policies, Official Gazette Ingestion, Payroll Simulator — **overlapping `/hr/payroll/simulator`, `/hr/payroll/statutory-programs`, and `/hr/payroll/setup`!**
5. **10+ Separate Operational Pages That Belong Inside the Run Wizard:**
   - Before running payroll, an HR admin must jump across: `/hr/payroll/calendar` → `/hr/payroll/variable-inputs` → `/hr/payroll/reimbursements-loans` → `/hr/payroll/tax` → `/hr/payroll/employee-salaries` → `/hr/payroll/runs` (or `command-hub`) → `/hr/payroll/approvals` → `/hr/payroll/disbursements` → `/hr/payroll/payslips` → `/hr/payroll/forms` → `/hr/payroll/statutory-registers` → `/hr/payroll/accounting-sync`!

#### Side-by-Side Comparison: Payroll Execution

| Payroll Dimension | Keka HR (Benchmark) | MasterHRMS (Actual) | Gap / Friction Analysis |
| --- | --- | --- | --- |
| **Pages Touched per Monthly Run** | **1 page** (`Payroll → Run Payroll` 6-step wizard) | **7–12 separate sidebar pages** across 2 competing run engines | **Extreme cognitive & click overhead** (25–40 clicks vs Keka's 10–14 clicks) |
| **Total Payroll Navigation Items** | **5 top tabs** (`Run Payroll`, `Salary Structure`, `Reports`, `F&F`, `Settings`) | **35 HR sidebar links / 40 `page.tsx` routes** | **7x navigation bloat**; users cannot tell `Payroll Home` vs `Payroll Hub` vs `Command Hub` vs `Payroll Runs` |
| **Step Count & Mental Model** | **6 clear linear business steps** (Attendance → Joinees/Exits → Revisions/Bonus → Reimbursements → Hold/Arrears → Review & Lock) | **16 opaque technical stages** (`command-hub`) OR **un-guided multi-button detail screen** (`runs/[id]`) | HR/Finance admins think in *business inputs*, not 16 backend state-machine stages |
| **Pre-Run Error Checking** | Grouped **"Review & Fix" modal** (By Employee / By Error Type) with 1-click deep-link to fix missing PAN/IFSC/Bank/UAN | Pre-payroll checklist + generic "Move blocked to off-cycle" button (`runs/[id]`); no grouped guided-fix deep-link modal | Admins must leave payroll, hunt down each employee profile, fix, and return |
| **Statutory Compliance (India)** | Auto PF/ECR, ESIC, multi-state PT, TDS/24Q, Form 16 (TRACES QR), 4 Labour Codes 50%-Basic validator | Strong All-India State/UT registry + Forms + Registers + Tax True-Up, **but scattered across 6 separate routes** (`tax`, `tax/year-end`, `statutory-programs`, `forms`, `statutory-registers`, `settings`) and **missing explicit 4 Labour Codes 50%-Basic wage warning** | Powerful backend buried under fragmented UX |
| **Bank Payouts** | Direct **Keka Pay / RazorpayX / ICICI / HDFC** instant disbursement + penny-drop status gate | Disbursements & routing pages + bank account top-up + HDFC_CMS bank advice format | Good foundation; needs direct status surfacing inside final step of unified wizard |
| **Employee Payslip & Tax UX** | Unified `Me → My Finances` (`My Pay`, `Taxes`, `FBP`, `Loans`, `Form 16`) with YTD summary | **8 separate ESS `/me/payroll/*` + `/me/benefits` pages**; strong AI Payslip Explainability, **but missing Flexible Benefit Plan (FBP) declaration & proof claims UX** | Consolidate into 1 tabbed `My Finances` hub + add FBP module |

#### Concrete Upgrade Pattern: MasterHRMS Unified 5-Step Payroll Wizard & 6-Hub Architecture
1. **Kill the Dual-Engine Split Immediately:** Deprecate the separate 16-stage UI in `/hr/payroll/command-hub` and `/hr/payroll` overview; unify behind **one canonical backend & UI** at `/hr/payroll` (Overview + Active Month Run) and `/hr/payroll/runs/[id]` (Guided 5-Step Run Wizard):
   - **Step 1: Sync Attendance, Leaves & LOP** (auto-runs Sync Agent; inline warning list for pending leave/regularization approvals with 1-click *Approve* or *Defer to Next Month*).
   - **Step 2: Joinees, Exits (F&F) & Revisions** (proration preview, auto-arrears calculation, inline F&F inclusion toggle).
   - **Step 3: Variable Inputs, Reimbursements, Loans & Holds** (embeds `/variable-inputs`, approved `/reimbursements-loans`, and per-employee `Hold Salary` toggle — zero page jumping!).
   - **Step 4: Guided Error-Fix & MoM Variance Preview** (Keka-style *"Review & Fix"* grouped drawer by Error Type / Employee with inline quick-edit for Bank/IFSC/PAN/UAN + existing Paydesk MoM Bridge & What-If overrides).
   - **Step 5: Approve (2FA), Disburse & Publish** (Maker-Checker approval + Bank Advice/RazorpayX payout + 1-click ECR/ESIC/PT/TDS pack + ESS Payslip publish + GL Auto-Post).
2. **Collapse 40 Payroll Pages → 6 Clean Tabbed Hubs:**
   - `Run Payroll` (Active Cycle Wizard, History, Off-Cycle, F&F, Contractors, Autopilot)
   - `Pay & Structures` (Employee Salaries, Salary Structures + 4 Labour Codes 50% Basic Validator, Components & Shift Rules, Compensation Revisions)
   - `Claims, Loans & EWA` (Reimbursements, Loans/Advances, Earned Wage Access)
   - `Tax & Statutory` (Tax Declarations & Proof Verification, Year-End True-Up, Statutory Programs, Forms & ECR/ESIC/24Q Registers)
   - `Disbursements & Accounting` (Bank Accounts, Bulk Payouts, Cost Allocation, GL Sync)
   - `Payroll Settings` (Merges `/hr/payroll/setup`, `/hr/payroll/settings`, `/hr/payroll/calendar`, `/hr/payroll/payslips/template`, and removes duplicate `salary-settings` from `/hr/settings`).

---

### Domain 4: Recruitment, Performance, Training, Assets & Offboarding / Exit Checklist

#### How Keka HR Executes This (2025–2026)
- **Recruitment (`Keka Hire`):** 4 clean top tabs (`Jobs`, `Candidates`, `Interviews`, `Offers`). Features AI resume parsing/ranking, 1-click multi-board posting, calendar-synced collaborative scorecards, e-signed offers, and **zero-click transition to Pre-boarding**. All lookup masters (sources, stages, interview templates, offer templates) live tucked inside `Hire → Settings`.
- **Performance (`Perform Suite`):** 4 clean top tabs (`Reviews`, `Goals / OKRs`, `Feedback`, `1:1s`). Connects company → department → individual OKRs, continuous praise/feedback, structured **1:1 meeting agendas/notes** between manager and reportee, 360° reviews, calibration/9-box, and PIPs.
- **Training (`Keka Learn LMS`):** Automatically assigns compliance/onboarding courses on Day 1 or role transfer, tracks quiz scores/certifications, and writes completed skills straight back into the employee profile for appraisal reviews.
- **Assets:** Integrated directly into `Org → Assets` AND the employee's `Profile → Assets` tab — tracks serial numbers, allocation date, condition, and **automatically flags unreturned hardware inside the Exit Clearance checklist**.
- **Exit & Offboarding (2025–2026 Overhaul):** Split into **Task Templates** + **Task Tracking** under `Org → Exits`:
  - Smart relative triggers (*X days before LWD*, *on LWD*, *X days after LWD*, or *after prior task completes*).
  - Distinct **Task Owner** vs **Approver**, department targeting, and **Mandatory Attachments** (handover doc, IT clearance receipt).
  - Seamless handoff to `Payroll → F&F` with **Provisional F&F Statements** and **Additional Settlements** (for post-exit bonus/reimbursement/clawback without reopening closed F&F!).

#### How MasterHRMS Currently Executes This (Verified in Code)
- **Recruitment (ATS) — 23 HR Sidebar Links / 34 `page.tsx` Files (`CMS/src/nav/hr-sidebar.ts:128-157`):**
  - Core ATS pipeline exists (`job-postings`, `pipeline`, `candidates`, `interviews`, `assessments`, `offers`, `referrals`, `campus`, `sourcing-campaigns`), **but** suffers from severe master-table bloat: **7 separate sidebar pages** just for dropdown masters (`offer-templates`, `job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`) + **5 onboarding pages** misfiled under Recruitment!
- **Performance & OKRs — 11 HR Sidebar Links (`CMS/src/nav/hr-sidebar.ts:177-191`) + Duplicate OKR Route:**
  - Has `goals`, `indicators`, `indicator-categories`, `cycles`, `reviews`, `reviews/schedule`, `appraisals` (9-Box, add-on gated), `feedback` (add-on gated), `pip`, `succession-skills` (add-on gated).
  - **Notable Duplication:** Tenant sidebar ALSO exposes `/okr` under `Work Management` AND links `/okr?tab=list|checkins|tree` under `Finance → Financial Goals` (`tenant-sidebar.ts:340-346`) while HR has `/hr/performance/goals`!
  - **Missing vs Keka:** No dedicated structured **Manager–Reportee 1:1 Meetings Agenda/Notes** module tied to Performance (HR Meetings `/hr/meetings` is generic calendar/rooms, not a continuous 1:1 coaching log linked to OKRs & appraisals).
- **Training & LMS — 7 HR Sidebar Links (`CMS/src/nav/hr-sidebar.ts:193-204`):**
  - Has `overview`, `employee-trainings/dashboard` (overlapping overview!), `programs`, `types` (single-master page), `sessions`, `employee-trainings`, `certifications` + Tenant sidebar `/learning-analytics`.
  - **Missing vs Keka:** Lacks automated Day-1 / role-change mandatory compliance course auto-enrollment triggers tied to Onboarding and Performance skill-gap remediation.
- **Assets — 4 HR Sidebar Links + 5 ESS Links (`hr-sidebar.ts:273-281`, `employee-sidebar.ts:207-215`):**
  - Clean on the HR side (`assets`, `types`, `depreciation`, `requests-maintenance`, plus `/disposal` in Tenant sidebar), **but** leaks admin-oriented pages (`Equipment Catalog /me/assets/types`, `Asset Valuation /me/assets/depreciations`, `Assets Overview /me/assets/dashboard`) into the Employee portal!
- **Offboarding & Exit — 6 Fragmented HR Pages (`hr-sidebar.ts:169-174` + `payroll/final-pay`):**
  - Split across `resignations`, `notice-period`, `terminations`, `exits` (checklist & F&F preview), `exit-intelligence` (Exit 2.0 & Alumni, add-on gated), and `/hr/payroll/final-pay`.
  - **Missing vs Keka (2025–2026):** Exit checklists in `/hr/lifecycle/exits/page.tsx` are basic boolean checkboxes (`isCompleted`) — lacking Keka's **relative LWD triggers**, **Owner vs Approver separation**, **Mandatory Attachment enforcement**, **automated SSO/email/user revocation trigger rules**, and **Post-F&F Additional Settlements** for late bonuses/recoveries!

#### Side-by-Side Comparison: Talent, Assets & Exit

| Module | Keka HR Tabs / Structure | MasterHRMS Pages / Sidebar Links | Specific Missing Capabilities / Gaps |
| --- | --- | --- | --- |
| **Recruitment** | 4 tabs (`Jobs`, `Candidates`, `Interviews`, `Offers`) + `Settings` | **34 pages / 23 HR sidebar links** (incl. 7 master pages + 5 onboarding pages) | Move 7 lookup masters into `Recruitment Settings` tab; move 5 onboarding routes to `Employees`; add 1-click multi-board sync & offer-to-preboard trigger |
| **Performance** | 4 tabs (`Reviews`, `Goals/OKRs`, `Feedback`, `1:1s`) + `Settings` | **11 HR links** + **6 ESS links** + `/okr` duplication | Missing structured **1:1 Coaching Notes** tied to OKRs/Reviews; consolidate `indicators`, `indicator-categories`, `cycles`, `schedule` into `Performance → Settings` |
| **Training / LMS** | Integrated `Keka Learn` (auto-assigned on onboarding/promotion) | **7 HR links** + **4 ESS links** + `/learning-analytics` | Add rule-based auto-assignment on Onboarding & Promotion; merge duplicate Overview + Dashboard + Types into 1 hub |
| **Assets** | Integrated `Org → Assets` + Employee Profile `Assets` tab | **4 HR links** + `/disposal` + **5 ESS links** | Remove `Asset Valuation` & `Equipment Catalog` from ESS; auto-block Exit Finalize when assigned assets remain unreturned |
| **Exit & F&F** | `Org → Exits` (`Task Templates` + `Task Tracking`) + `Payroll → F&F` | **6 separate HR pages** + **2 ESS pages** | Add **LWD-relative task triggers**, **Owner ≠ Approver**, **Mandatory clearance attachments**, **Provisional F&F PDF**, and **Post-F&F Additional Settlements** |

---

### Domain 5: Employee Self-Service (ESS) UX & Settings / Admin Information Architecture

#### How Keka HR Avoids Page Sprawl (The Core Architectural Secret)
Keka achieves consumer-grade simplicity across an enterprise feature set through **5 strict IA design rules**:
1. **Fixed Icon Rail (9–11 Modules Max):** Never exposes sub-modules, lookup tables, or individual request types in the primary left sidebar.
2. **Horizontal Top Tabs + Contextual Sub-Tabs:** Clicking `Me`, `My Finances`, `Org`, `Time Attend`, or `Payroll` reveals 4–6 clean top tabs, keeping the URL and mental model anchored inside the domain.
3. **Slide-Over Drawers for Secondary Actions:** Applying for leave, regularizing a punch, logging an expense, adding a goal, or fixing a payroll error opens a contextual slide-over drawer — **never** a brand-new full-page navigation that breaks user context.
4. **Actionable `Inbox` Separating Tasks from Passive Notifications:** Keka's `Inbox` (`Take Action | Archive`) lets managers/employees approve leaves, regularizations, expenses, shift swaps, and exit tasks inline with comments and attachments — distinct from passive bell alerts.
5. **Global Settings vs In-Module Settings + Implicit Roles:**
   - **Global Settings** owns ONLY cross-cutting platform concerns: `Roles & Permissions` (with **Explicit Admin Roles** + **Implicit Org Roles** like *Reporting Manager*, *L2 Manager*, *Department Head*, *BU Head* auto-derived from the org tree!), `Entity Visibility Rules`, `Integrations/APIs`, and `Global Notifications`.
   - Every operational module (`Org`, `Time Attend`, `Payroll`, `Hire`, `Performance`, `Exits`) owns its own `Settings` tab at the far right of its horizontal tab bar — so HR never wonders whether Leave Types live in HR Settings, Tenant Settings, or Leave Management.
6. **Always-Visible Top Global Search Bar:** Prominently centered in the header (not hidden behind an icon/hotkey), returning live contextual results across people, policies, settings, and direct actions (*"Apply Leave"*, *"Download Form 16"*).

#### How MasterHRMS Currently Handles ESS & Settings IA (Verified in Code)
- **Employee Self-Service Sprawl (`CMS/src/nav/employee-sidebar.ts` — 87 Sidebar Paths / 102 `page.tsx` Files):**
  - **Confirmed Duplicate & Overlapping ESS Routes:**
    1. `My Approvals` (`/me/approvals`) **AND** `Team Manager Hub` (`/me/team/hub`) — code audit confirmed BOTH call `/api/v1/me/team/approvals` and implement the exact same leave, regularization, and profile-change approve/reject mutations!
    2. `My Awards` (`/me/awards`) **AND** `Lifecycle Awards` (`/me/lifecycle/awards`) — two different sidebar links for employee awards!
    3. `My Profile Card` (`/me/profile`) **AND** `My Profile & Account` (`/me/account`) **AND** `My Profile Requests` (`/me/profile/change-requests`) — 3 separate sidebar pages for personal profile!
    4. `My Attendance`, `My Attendance Requests`, `My Regularizations`, `My WFH Requests`, `My Shift`, `My Shift Swaps`, `My Daily Report`, `My Timesheet`, `My Selfie & Field Punch`, `Attendance Policy` — **10 separate sidebar items** for one domain!
    5. `My Payslips`, `My Salary Structure`, `My Salary Revisions`, `My Claims & Loans`, `My Tax Declarations`, `My Form 16 & Statutory`, `My Earned Wage Access`, `My Benefits & ESOPs` — **8 separate sidebar items**!
    6. `Assets Overview`, `My Assigned Assets`, `My Asset Requests`, `Equipment Catalog`, `Asset Valuation` — **5 separate sidebar items**, exposing depreciation/valuation tables to regular employees!
    7. `My Meetings`, `Meeting Hub` (`/meeting-hub` — breaks `/me/*` scoping!), `My Action Items`, `My Video Meetings` (`/me/zoom-meetings`) — **4 separate meeting routes**!
- **Settings & Admin Sprawl (Verified 4-Way Overlap):**
  1. `/tenant/settings` (`CMS/src/app/(workspace)/tenant/settings/page.tsx`): Wraps `HzSettingsOverview` (18 categories) + `TenantSystemSettingsConsole` (`mode="tenant"`).
  2. `/tenant/hrm-setup` (`CMS/src/app/(workspace)/tenant/hrm-setup/page.tsx`): Renders the exact same `TenantSystemSettingsConsole` (`mode="hrm-setup"`).
  3. `/hr/settings` (`CMS/src/app/(workspace)/hr/settings/page.tsx` — **3,073 lines!**): Re-implements **15 overlapping settings sections** including `Company Profile & GST`, `Brand Settings`, `Roles & Modules`, `Gateways & Storage`, `Leave Types & Quotas` (duplicates `/hr/leave/types`!), `Departments & Teams` (duplicates `/hr/organization/departments`!), `Salary & Statutory` (duplicates `/hr/payroll/setup` AND `/hr/payroll/settings`!), `Approval Workflows` (duplicates `/workflows` & `/workflow-approval-levels`!), `Dynamic Custom Fields` (duplicates `/custom-fields`!), `AI Model Keys` (duplicates `/ai-settings`!), and `Invoice & Billing Terms` (ERP billing inside HR settings!).
  4. **30+ Standalone Single-Master Sidebar Pages:** Across `Organization Structure` (14 pages), `Recruitment` (7 master pages), `Documents` (categories, contract-templates, templates), `Meetings` (rooms, types), `Assets` (types), `Training` (types), `Performance` (indicator-categories, indicators, cycles), and `HR Settings` (`hr-policies`, `reminders`).
- **Global Search Note:** `WorkspaceShell.tsx` DOES include a `CommandDialog` search (`all | people | payslips | runs | actions | pages`), which is a solid foundation — making it a visible Keka-style centered search pill in the top header and indexing **all consolidated settings tabs** (e.g., typing *"PF ceiling"* or *"Leave types"* jumps straight to the exact tab) will dramatically boost discoverability.

#### Side-by-Side Comparison: ESS & Settings IA

| IA Dimension | Keka HR | MasterHRMS (Actual) | Target Consolidation Win |
| --- | --- | --- | --- |
| **Employee Portal Routes** | **5 top-level pillars** (`Home`, `Me`, `Inbox`, `My Team`, `My Finances`) + `Org` + `Helpdesk` | **102 `/me/*` pages** across **87 sidebar links** in 6 nested sections | Cut **87 ESS links → ~12 primary items / 6 tabbed hubs** (**-86% clutter**) |
| **HR Admin Routes** | **6 core admin modules** with horizontal top tabs & in-module Settings | **221 `/hr/*` pages** across **176 sidebar links** | Cut **176 HR links → ~10 primary modules / ~40 tabbed hubs** (**-77% clutter**) |
| **Where to Configure Settings** | **2 crystal-clear places:** `Global Settings` (platform/RBAC/integrations) + `<Module> → Settings` tab | **6+ conflicting hubs** (`/tenant/settings`, `/tenant/hrm-setup`, `/hr/settings`, `/hr/payroll/setup`, `/hr/payroll/settings`, `/workflows`) + 30+ standalone master pages | **1 Single `Workspace & Global Settings` hub** + **1 `Settings` tab inside each HR domain** |
| **Role & Approval Scoping** | **Explicit Admin Roles + Implicit Org Roles** (Reporting Manager, L2 Manager, Dept Head, BU Head) | Explicit RBAC roles (`/tenant/roles`) + manual approval workflow builders (`/hr/settings`, `/workflow-approval-levels`) | Add **Implicit Dynamic Roles** so approval chains never break when managers change! |
| **Chat / Collaboration Bots** | Native **Slack & Microsoft Teams** interactive clock-in, leave apply & manager approve cards | Native **WhatsApp HR Bot** (strong for India frontline/SMB), but no Slack/MS Teams approval bot | Keep WhatsApp Bot AND add Slack/MS Teams adaptive approval cards for IT/corporate teams |

---

## Click / Touchpoint Reduction Matrix (Current MasterHRMS vs Keka HR vs Target MasterHRMS)

| Core User Workflow | Keka HR Touchpoints | MasterHRMS Current Touchpoints | MasterHRMS Target Touchpoints | Key Simplification Lever |
| --- | --- | --- | --- | --- |
| **1. Onboard a New Hire (HR)** | **3 clicks / 6 fields** (Quick Invite → candidate self-fills rest) | **5 pages / 45+ fields** (`/hr/employees/new`) OR 4 separate Recruitment onboarding pages | **3 clicks / 6 fields** (Quick Invite + auto-policy preset) | Make Pre-boarding self-fill the default hire flow; move out of Recruitment add-on silo |
| **2. Run Monthly Payroll (50–500 staff)** | **1 page, 6 guided steps (~12 clicks)** incl. guided error fix & bank release | **7–12 pages across 2 engines (~30–40 clicks)** | **1 page, 5 guided steps (~10–12 clicks)** | Merge `command-hub` + `runs` into 1 wizard; inline Guided Error-Fix & Variable/Hold steps |
| **3. Employee Apply Leave (with team check)** | **1 page + 1 drawer (3 clicks)** — balance & team overlap visible inline | **3 separate pages (7–9 clicks)** (`/balance` → `/team-calendar` → `/applications`) | **1 page + 1 drawer (3 clicks)** | Consolidate `/me/leave/*` into 1 hub + embed Team Overlap strip inside Apply modal |
| **4. Employee Regularize Missed Punch** | **2 clicks** (click anomaly row in Attendance log → submit drawer) | **5 clicks** (Records → sidebar → Regularizations → re-enter date → submit) | **2 clicks** (inline `Regularize` button on every log row) | Consolidate `/me/attendance/*` into 1 hub with inline row actions |
| **5. Configure Statutory PF/ESI/PT & Cutoff** | **1 place** (`Payroll → Settings → Statutory / Pay Cycle`) | **3 overlapping pages** (`/hr/settings`, `/hr/payroll/setup`, `/hr/payroll/settings`) | **1 place** (`Payroll → Settings` tabbed hub) | Delete duplicate `salary-settings` from `/hr/settings` & merge `setup` into `settings` |
| **6. Manager Approve Pending Team Requests** | **1 unified `Inbox → Take Action`** (leaves, attendance, expenses, exits inline) | Split across `/me/approvals` AND `/me/team/hub` (duplicated APIs!) + `/hr/approvals` | **1 unified `Inbox / Approvals`** tab with inline approve/reject | Merge `/me/approvals` + `/me/team/hub` Approvals tab; keep `My Team` focused on team status/calendar |
| **7. Offboard & Settle F&F** | **2 connected hubs** (`Org → Exits` → `Payroll → F&F` + Additional Settlements) | **6 separate HR pages** (`resignations`, `notice-period`, `terminations`, `exits`, `exit-intelligence`, `final-pay`) | **1 Exit Hub + 1 F&F tab** inside Payroll | Unify resignation/notice/clearance/alumni into 1 `Exits` hub with relative LWD triggers & F&F link |

---

## Concrete, Prioritized Upgrade Roadmap for MasterHRMS

### Phase 1 — P0 High-Impact Simplifications (Fix Before / Immediately After Go-Live)
1. **Unify Payroll Execution & Fix Hardcoded Defaults:**
   - Merge `/hr/payroll/dashboard`, `/hr/payroll`, `/hr/payroll/command-hub`, and `/hr/payroll/runs` into **one canonical Payroll Run Wizard** (5 steps) backed by a single unified API contract.
   - Fix the hardcoded `selectedMonth = 10, selectedYear = 2026` bug in `CMS/src/app/(workspace)/hr/payroll/command-hub/page.tsx:53-54` if retained temporarily during migration.
   - Add Keka-style **"Review & Fix" Guided Error Modal** (grouped *By Error Type* and *By Employee* with inline quick-edit for missing PAN, Bank Account, IFSC, UAN, or failed penny-drop) right inside Step 4 before Lock.
   - Add **4 Labour Codes 50%-Basic Wage Compliance Warning** inside Salary Structures and Payroll Run validation.
2. **Eliminate Settings Duplication & Collapse 30+ Single-Master Pages:**
   - Remove duplicated tabs (`salary-settings`, `departments`, `leave-types`, `company-profile`, `workspace-branding`, `invoice-settings`, `ai-settings`, `custom-fields`) from the 3,073-line `/hr/settings/page.tsx` and retire `/tenant/hrm-setup` in favor of **one clean `/tenant/settings` (Global Settings)** + **domain-level `Settings` tabs** (`Org`, `Attendance`, `Leave`, `Payroll`, `Recruitment`, `Performance`, `Exits`) with `next.config.ts` redirects preserving all old URLs.
   - Merge `/hr/payroll/setup` into `/hr/payroll/settings` (one source of truth for PF/ESI/PT/Cutoffs/Bank Formats/Statutory Registry).
3. **Deduplicate & Streamline Employee Self-Service (`/me/*`):**
   - Consolidate **87 ESS sidebar links → 6 clean top-level ESS hubs** mirroring Keka's proven mental model:
     - `Home` (`/me/dashboard`)
     - `Inbox` (`/me/approvals` — unified actionable approvals & submitted requests; remove duplicate approval queue from `/me/team/hub`)
     - `Me` (Tabbed: `Profile & Docs` [merging `/me/profile`, `/me/account`, `/me/profile/change-requests`, `/me/documents/*`], `Attendance` [merging all 10 `/me/attendance/*` routes with inline Regularize], `Leave` [merging all 5 `/me/leave/*` routes with inline Team Conflict Preview], `Performance & Learning`, `Assets` [removing admin Valuation/Catalog pages], `Career & Exit` [merging `/me/awards` + `/me/lifecycle/awards`])
     - `My Team` (`/me/team/hub` — visible only when `hasDirectReports === true`: Team Summary, Who's Off Calendar, Team Attendance, Team Goals)
     - `My Finances` (`/me/payroll` — Tabbed: `Payslips & YTD`, `Salary & Revisions`, `Tax & Form 16`, `Claims, Loans & EWA`, `Benefits & ESOPs`)
     - `Org & Helpdesk` (`Directory`, `Org Chart`, `Holidays & Announcements`, `Helpdesk`, `Social & POSH`)

### Phase 2 — P1 Workflow Upgrades (Match & Beat Keka HR Ergonomics)
4. **Candidate-Driven Pre-boarding & Auto-Policy Onboarding:**
   - Move Onboarding out of `Recruitment (ATS)` into `Employees → Onboarding`, un-gate basic candidate self-onboarding from the `preboarding-bgv` add-on (keep automated third-party DigiLocker/BGV verification as the paid upgrade), and add **Quick Invite (6 fields)** + **Policy Auto-Assignment Profiles** (Location/Department/Grade → auto-maps Shift, Attendance Policy, Leave Policy, Holiday Calendar, Pay Group).
5. **4-Layer Time Engine & Automated Penalisation Policies:**
   - Group Attendance configuration into Keka's intuitive 4 tabs: `Capture Schemes (Geo/IP/Biometric/Selfie)` → `Tracking Policies (Grace/Min Hours/Regularization)` → `Penalisation Rules (Late Marks → LOP/Leave + Manager Waivers)` → `Shifts & Weekly Offs (Visual Roster Calendar)`.
6. **Exit 2.0 Task Engine & Post-F&F Additional Settlements:**
   - Upgrade `/hr/lifecycle/exits` checklists with **relative LWD triggers** (`-7d`, `LWD`, `+3d`), **Owner vs Approver** split, **mandatory clearance attachment** toggle, and hard auto-check against unreturned assigned Assets.
   - Add **Provisional F&F Statement PDF** and **Additional Settlement** workflow inside `/hr/payroll/final-pay` so post-exit variable payouts or recoveries never require reopening a finalized settlement.

### Phase 3 — P2 Competitive Differentiators (Surpass Keka HR)
7. **Flexible Benefit Plan (FBP) Module in ESS & Payroll:** Add annual FBP component allocation (Fuel, Meal, Telecom, Books, LTA) + bill upload & verification workflow inside `My Finances → Tax & FBP`, closing a major Indian mid-market payroll expectation.
8. **Implicit Organizational Roles & Always-Visible Global Command Bar:** Support dynamic `Reporting Manager`, `L2 Manager`, `Department Head`, and `Location HR` implicit roles across approvals and visibility rules, and promote `WorkspaceShell.tsx`'s `CommandDialog` into an always-visible centered top search bar indexing employees, actions, and individual settings tabs.
9. **Slack & Microsoft Teams Interactive Approval Bots + Mobile Parity:** Pair MasterHRMS's existing WhatsApp HR Bot with native Slack & MS Teams adaptive cards (Clock-in, Apply Leave, 1-click Manager Approve) and keep mobile PWA/app workflows strictly fast and action-focused (exploiting Keka's #1 user complaint on G2/Capterra: sluggish mobile feature parity).
10. **1:1 Coaching Workspace & Matrix Org Chart:** Add lightweight `1:1s` (shared agenda, private/shared notes, action items linked to OKRs) inside Performance and upgrade the Org Chart with dotted-line managers, span-of-control metrics, and open ATS headcount placeholders.

---

## Reference Evidence Appendix (MasterHRMS Audited Files & Counts)

| Audited MasterHRMS File / Path | Verified Observation |
| --- | --- |
| `CMS/src/nav/hr-sidebar.ts` | **176** navigation path entries across 7 sections; `Payroll Management` alone has **35** sidebar links; `Recruitment (ATS)` has **23** links (incl. 5 onboarding + 7 lookup masters); `Attendance` has **16** links; `Organization Structure` has **13** links |
| `CMS/src/nav/employee-sidebar.ts` | **87** navigation path entries across 6 sections; duplicate routes (`/me/awards` & `/me/lifecycle/awards`, `/me/profile` & `/me/account`, `/me/approvals` & `/me/team/hub`); 10 Attendance links; 5 Asset links incl. `Asset Valuation` |
| `CMS/src/nav/tenant-sidebar.ts` | **375** navigation path entries; embeds full HR suite + `/provident-fund` + duplicate `/okr` under Work Management & Finance |
| `CMS/src/app/(workspace)/hr/payroll/command-hub/page.tsx` | 16-stage payroll cycle engine (`/api/payroll/cycles`), competing with `/hr/payroll/runs`; lines 53–54 hardcode `selectedMonth=10, selectedYear=2026` |
| `CMS/src/app/(workspace)/hr/payroll/runs/page.tsx` & `runs/[id]/page.tsx` | Separate Paydesk run engine (`/api/v1/hr/payroll/runs`, `/api/v1/figma-suite/payroll/runs/*`, `paydeskApi`) with MoM bridge, hold/overrides & 2FA OTP drawer |
| `CMS/src/app/(workspace)/hr/payroll/page.tsx` | Third entry point querying `/api/payroll/runs` and linking to both `command-hub` and `runs` |
| `CMS/src/app/(workspace)/hr/payroll/setup/page.tsx` & `settings/page.tsx` | Split payroll setup vs 1,204-line All-India Statutory Settings Center, overlapping `salary-settings` inside `/hr/settings` |
| `CMS/src/app/(workspace)/hr/settings/page.tsx` | 3,073-line mega-file duplicating Tenant Settings (`company-profile`, `workspace-branding`, `system-settings`, `ai-settings`, `invoice-settings`) and HR masters (`departments`, `leave-types`, `salary-settings`, `approvals`, `custom-fields`) |
| `CMS/src/app/(workspace)/tenant/settings/page.tsx` & `tenant/hrm-setup/page.tsx` | Both render `TenantSystemSettingsConsole` (`mode="tenant"` vs `mode="hrm-setup"`), creating a 3rd overlapping settings hub |
| `CMS/src/app/(workspace)/hr/employees/new/page.tsx` | 2,142-line 5-step manual HR employee entry wizard disconnected from `/hr/recruitment/preboarding` |
| `CMS/src/app/(workspace)/hr/attendance/page.tsx` & `hr/recruitment/onboarding/page.tsx` | Pure wrapper aliases re-exporting `./records/page` and `../candidate-onboarding/page` respectively |
| `CMS/src/components/layout/WorkspaceShell.tsx` | Implements `CommandDialog` global search (`all | people | payslips | runs | actions | pages`) via `paydeskApi` |
