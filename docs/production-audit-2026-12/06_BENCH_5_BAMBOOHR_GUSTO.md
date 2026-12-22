# Competitive Benchmark Report (BENCH-5): BambooHR & Gusto vs. MasterHRMS

**Audit Date:** 2026-12-22  
**Benchmark Pair:** **BambooHR** (Global Gold Standard for Ultra-Simple HR Information Architecture & Human-Centric ESS) & **Gusto** (Global Gold Standard for 3-Step Zero-Friction Payroll, Self-Onboarding & Financial Wellness UX)  
**Target System Audited:** MasterHRMS (`C:\Users\TSV Global Solutions\Documents\hrms` — Live Route & Source Inspection)  
**Scope:** Strictly read-only architectural, workflow, and UX audit comparing verified 2025–2026 BambooHR & Gusto workflows against MasterHRMS's actual implemented routes, sidebars, and UI components.

---

## 1. Executive Summary & Quantitative IA Scorecard

MasterHRMS possesses **substantially deeper regional statutory, enterprise attendance, LMS, asset depreciation, and ERP/GL functionality** than either BambooHR or Gusto. However, from a usability, navigation, and workflow-velocity standpoint, MasterHRMS suffers from severe **Information Architecture (IA) sprawl, dual-engine fragmentation, and excessive click friction**.

While BambooHR and Gusto win global market share by aggressively hiding configuration complexity behind a **7–10 item primary sidebar**, **one unified Settings hub**, **self-service employee onboarding**, and a **3-step Payroll Run wizard (or zero-click AutoPilot)**, MasterHRMS currently exposes **356 HR/Employee/Tenant routes** (`221` `/hr/*` + `102` `/me/*` + `33` `/tenant/*`, within `625` total workspace pages) and packs **176 links into the HR sidebar**, **87 links into the Employee sidebar**, and **375 links into the Tenant Admin sidebar**.

### High-Level Architecture & Friction Comparison

| Metric / UX Dimension | **BambooHR (2025–2026)** | **Gusto (2025–2026)** | **MasterHRMS (Measured in Code)** | Gap / Severity |
| --- | --- | --- | --- | --- |
| **HR Admin Sidebar Links** | ~7–9 top-level items + 1 Settings Gear | ~8–10 flat items + 1 Settings tab | **176 sidebar links** across 221 `/hr/*` pages (`hr-sidebar.ts`) | **P0-Blocker** (20x nav bloat) |
| **Employee (ESS) Sidebar Links** | **5–6 items** (`Home`, `My Info`, `People`, `Files`, `Community`, `Account`) | **6–7 items** (`Home`, `Pay`, `Time off`, `Documents`, `Benefits`, `Job & pay`, `Personal`) | **87 sidebar links** across 102 `/me/*` pages (`employee-sidebar.ts`) | **P0-Blocker** (14x nav bloat) |
| **Tenant / Super-Workspace Sidebar** | Unified with Admin Settings (no duplicate sidebar) | Role toggle (`Admin` ↔ `Employee`) | **375 sidebar links** (`tenant-sidebar.ts` re-embeds entire HR tree + ERP/POS/CRM) | **P0-Blocker** |
| **Payroll Navigation Footprint** | 1 `Payroll` tab (with internal sub-tabs) | 1 `Pay` -> `Run payroll` hub | **34 sidebar links / 39 routes**, **3 competing Home/Hubs**, **2 parallel execution engines** | **P0-Blocker** |
| **Monthly Payroll Execution Steps** | Prep (Auto-Synced) → Preview/AI Flags → Approve & Submit (**3–4 steps**) | `1. Hours & Earnings` → `2. Time Off` → `3. Review & Submit` (**3 steps** or **0-click AutoPilot**) | **6 manual stage clicks** across a **16-stage stepper** (`/hr/payroll/command-hub`) OR **5 separate full-page route hops** (`PayRunStageBar` on `/hr/payroll/runs`) | **P0-Blocker** |
| **Settings & Master Data IA** | **1 Settings Gear** with persistent left vertical sub-nav | **1 Settings Tab** with clean vertical sections | **Scattered across 3 Settings consoles + 25+ standalone `*-types` / `*-categories` / `*-templates` / `*-policies` pages** | **P0-Blocker** |
| **New Hire Data Entry Burden (HR)** | Automated role-based onboarding packet + employee self-entry | **4–5 fields** (Name, Email, Start Date, Comp) → Employee self-onboards | **5-step 2,142-line manual HR wizard** (`/hr/employees/new`) requiring HR to enter Address, Blood Group, Bank, PAN, Aadhaar, UAN, ESI, Docs | **P1-High** |
| **Employee Profile Tabs** | ~7 visible tabs + `More ▾` overflow + Custom Tab Builder | Clean vertical ESS profile sections | **17 horizontal scrolling tabs** on `/hr/employees/[id]` (3,846 lines), with `All Details` duplicating 5 other tabs | **P1-High** |
| **India Statutory, Biometrics, LMS & ERP Depth** | US-only native Payroll; no native LMS; basic Asset fields | US-only native W-2 Payroll (EOR via partner); no LMS; no Asset register | **Full India 36-State PT/LWF, EPF/ESIC/TDS/Form 16, Labour Code Gratuity, Biometric/Geo/QR/Selfie, LMS, Asset Depreciation, GL Sync** | **MasterHRMS Advantage** |

---

## 2. Deep-Dive Domain Comparison (5 Core Pillars)

### Domain 1: Employee Onboarding & Core Directory

#### How BambooHR & Gusto Execute (2025–2026 Gold Standard)
- **Gusto Self-Onboarding (4-Field HR Handoff):** To hire an employee, HR enters only **Name, Email, Start Date, Work Location, and Compensation/Title**, then sends an invite. The new hire logs into a guided **Self-Onboarding Portal** to enter personal details, home address, emergency contacts, bank routing (including multi-account paycheck splitting), tax withholdings (W-4), and e-sign offer letters/handbooks. Even after departure, employees retain **Lifetime Access** to their Gusto account for historical payslips and tax forms (W-2s).
- **BambooHR Automated Onboarding Packets:** Creating a hire automatically triggers role-specific onboarding templates (remote, hybrid, office, field, executive) that distribute timestamped tasks across **HR, IT, Hiring Manager, and Buddy** simultaneously, bundled with e-signature packets and an automated welcome email introducing the team.
- **BambooHR Core Directory & Org Chart Cohesion:** Directory rows feature a direct **"View in Org Chart"** shortcut (opening contextually so search filters aren't lost), and every Employee Profile displays a persistent left-margin Org Chart link + clean horizontal tabs (~7 visible + `More ▾` dropdown + admin Custom Tab Builder).

#### MasterHRMS Actual Implementation (Verified in Code)
- **HR-Heavy 5-Step Manual Creation Wizard:** `CMS/src/app/(workspace)/hr/employees/new/page.tsx` (2,142 lines) forces HR through 5 sequential form steps (`Personal` → `Employment` → `Contact` → `Banking & Compensation` → `Documents`) capturing Blood Group, Marital Status, Emergency Contact, District/City/Zip, Bank Account/IFSC, PAN, Aadhaar, UAN, ESI, PF, and Document Uploads — work that Gusto offloads 100% to the employee.
- **Onboarding Misplaced & Fragmented Across 5 Routes:** Onboarding is buried under **Recruitment (ATS)** (`CMS/src/nav/hr-sidebar.ts#L169-L173`), NOT under Employees or Lifecycle, and fragmented into **5 separate menu links**:
  1. `/hr/recruitment/onboarding` (which is a thin 7-line alias directly re-exporting `/hr/recruitment/candidate-onboarding/page.tsx`!)
  2. `/hr/recruitment/candidate-onboarding` (1,061 lines — requires HR to manually select person + checklist template + buddy via modal)
  3. `/hr/recruitment/preboarding` (addon-gated `preboarding-bgv`)
  4. `/hr/recruitment/onboarding-checklists` (separate master page)
  5. `/hr/recruitment/check-items` (separate sub-master page for checklist items!)
- **Missing New-Hire Self-Onboarding Portal on `/me/*`:** Inspecting `CMS/src/app/(workspace)/me/recruitment/onboarding/page.tsx` (119 lines) reveals it is titled **"My Onboarding & Buddy Responsibilities"** — showing checklist items assigned to existing buddies for *incoming* candidates, NOT a Gusto/BambooHR new-hire self-onboarding wizard where a new joiner completes KYC, banking, emergency contact, and e-signatures before Day 1.
- **Overloaded 17-Tab Employee 360 Profile:** `CMS/src/app/(workspace)/hr/employees/[id]/page.tsx` (3,846 lines) has a comment on line 1601 saying `Right Column — Six Primary Tabs`, yet renders **17 horizontal scrolling tabs** (`overview`, `basic-info`, `employment`, `contact`, `banking`, `certifications`, `documents`, `lifecycle`, `attendance`, `leave`, `payroll`, `compensation`, `assets`, `training`, `qualifications-experience`, `family`, `audit-trail`). Notice:
  - `All Details` (`overview`) literally duplicates 5 tabs (`basic-info`, `employment`, `contact`, `banking`, `documents`).
  - `Payroll & Payslips` and `Compensation` are split into 2 tabs.
  - `Certifications` and `Training & Courses` are split into 2 tabs.
  - There is **no `Onboarding` / `Offboarding` tab** on the employee profile and **no direct "View in Org Chart" jump link** from `/hr/employees` directory rows or profile headers.

#### Gaps & Upgrade Patterns (Domain 1)
1. **Add "Quick Invite & Self-Onboard" Mode to `/hr/employees/new` (Gusto Pattern):** Make the default Add Employee flow a **1-screen 5-field modal** (`Full Name`, `Email`, `Role/Dept/Manager`, `Start Date`, `CTC / Pay Structure` + checkbox `Send Self-Onboarding Invite`). Keep the full 5-step HR entry form as an optional `"Enter full details manually"` toggle.
2. **Build True New-Hire Self-Onboarding Guided Flow on `/me/onboarding`:** On first login (or pre-joining invite link), walk the new hire through 4 clean cards (`1. Personal & Emergency Info` → `2. Bank & Statutory KYC (PAN/Aadhaar/UAN)` → `3. Upload & E-Sign Documents` → `4. Meet Your Team & Buddy`).
3. **Collapse 5 Onboarding Routes → 1 Unified Tabbed Hub + Retire Duplicate Alias:** Move Onboarding out of ATS into `Workforce` as `/hr/onboarding` with tabs (`Active Joiners` | `Pre-Boarding & KYC` | `Checklist Templates`), retiring `/hr/recruitment/onboarding` (alias) and merging `onboarding-checklists` + `check-items` into a single nested template builder.
4. **Slim Employee 360 Profile (`/hr/employees/[id]`) from 17 Tabs → 7 Primary Tabs + `More ▾` (BambooHR Pattern):** Consolidate into `Personal & Contact` | `Job & Org` | `Pay & Banking` | `Time & Leave` | `Documents` | `Performance & Training` | `More ▾` (`Assets`, `Lifecycle & Onboarding/Exit`, `Family`, `Qualifications`, `Audit Trail`) + add a 1-click **"View in Org Chart"** button on Directory rows and Profile left card.
5. **Preserve Read-Only Alumni Portal Access Post-Exit (Gusto Lifetime Access Pattern):** Instead of hard-locking login on `/hr/lifecycle/exits/[id]/finalize`, transition terminated users to an `ALUMNI_READONLY` scope granting access solely to historical Payslips, Form 16, Relieving/Experience Letters, and F&F Settlement statements.

---

### Domain 2: Attendance, Shifts & Leave Management

#### How BambooHR & Gusto Execute (2025–2026 Gold Standard)
- **BambooHR Unified "Time & Attendance":** Merges **Shift Scheduling**, **Time Tracking** (web, mobile geofence, PIN/badge/facial kiosk), and **PTO/Leave** into one calendar-centric workspace. When a manager builds a shift schedule, **approved PTO and public holidays appear directly on the shift grid** to block scheduling conflicts. Clock-ins can be **automatically constrained to scheduled shift grace windows** to prevent unauthorized early punches.
- **BambooHR Employee Leave UX:** Employees open **My Info → Time Off** (or the Home widget), see a live **Time-Off Calculator** projecting their balance *on any future date* (factoring in future accruals and pending requests), submit in 2 clicks, and view the **"Who's Out"** team calendar directly on the homepage. Managers approve/deny in 1 click from the Home **"Needs Your Attention"** widget.
- **Gusto AutoSync Time-to-Payroll:** Hours logged via web, mobile geofence, or shared kiosk auto-sync into the next payroll run. Managers perform **1-click bulk timesheet approval**, and approved regular hours, overtime, and PTO flow straight into Payroll Step 1 (`Hours & Earnings`) with zero manual "Lock Attendance" ritual or CSV export.

#### MasterHRMS Actual Implementation (Verified in Code)
- **Severe Route Fragmentation (37 Separate Routes Across HR & ESS):**
  - **HR Attendance (`hr-sidebar.ts#L98-L119`):** **16 sidebar links** (`/hr/attendance`, `matrix`, `records`, `live`, `daily-reports`, `verification`, `smart`, `kiosk`, `timesheets`, `regularizations`, `overtime`, `wfh`, `shifts`, `shift-swaps`, `policies`, `devices`) across **18 `page.tsx` routes** (note: `/hr/attendance` is a 5-line re-export of `/hr/attendance/records`, and both `/hr/attendance/timesheet` AND `/hr/attendance/timesheets` exist!).
  - **HR Leave (`hr-sidebar.ts#L121-L132`):** **6 sidebar links** (`Leave Hub`, `Leave Applications`, `Leave Balances`, `Leave Types`, `Leave Policies`, `Encashment & Comp-Off`) — while **Holidays** sits detached under `Organization Structure` (`/hr/organization/holidays`)!
  - **Employee Attendance (`employee-sidebar.ts#L118-L133`):** **10 separate sidebar links** (`My Selfie & Field Punch`, `My Attendance`, `My Attendance Requests`, `My Daily Report`, `My Timesheet`, `My Regularizations`, `My WFH Requests`, `My Shift`, `My Shift Swaps`, `Attendance Policy`)! An employee must decide whether a missed punch goes under `My Attendance Requests` or `My Regularizations`!
  - **Employee Leave (`employee-sidebar.ts#L135-L145`):** **5 separate sidebar links** (`My Leave`, `My Leave Balance`, `Team Leave Calendar`, `My Comp-Off & Encashment`, `Leave Policy`).
- **Strengths Already Built in MasterHRMS:**
  - `/me/dashboard/page.tsx` already provides a 1-click GPS Check-In/Out live timer and an inline "Apply Leave" modal!
  - `/me/leave/applications/page.tsx` already has a backend dry-run balance calculator (`dryRunData`) and dynamic policy validation (`halfDayAllowedByPolicy`).
  - `/hr/attendance/shifts/page.tsx` already embeds `HzShiftRosterPlanner` with `templates | planner | open_shifts` tabs.
  - `/hr/leave/page.tsx` (`HrLeaveOverviewPage`) already tries to act as a tabbed hub (`Requests | Leave Types | Leave Policies | All Workspaces`), yet all 6 sub-pages remain exposed as individual sidebar links.
- **Key Gaps vs. BambooHR & Gusto:**
  1. **No Unified "Who's Out" Widget on HR & Employee Dashboards** paired with a **Future-Date Accrual Projector** ("What will my Earned Leave balance be on Dec 25?").
  2. **Disconnected Attendance → Payroll Bridge:** Attendance does not silently auto-sync into a single live payroll draft; HR must explicitly visit `/hr/payroll/command-hub` to click `Lock Attendance & Leave (Stages 3–4)` OR visit `/hr/payroll/runs/[id]` to click `Run Sync Agent`, and separately inspect `/hr/attendance/regularizations`, `/hr/attendance/overtime`, and `/hr/leave/applications` to ensure nothing is unapproved.
  3. **Configuration Masters Pollute Daily Navigation:** `Attendance Policies`, `Verification Masters`, `Biometric Devices`, `Leave Types`, `Leave Policies`, and `Holidays` occupy prime sidebar real estate instead of living inside a unified Settings tab.

#### Gaps & Upgrade Patterns (Domain 2)
1. **Collapse 16 HR Attendance Links → 3 Clean Workspaces:**
   - `/hr/attendance` (Tabbed Hub: `Live & Daily` | `Monthly Matrix` | `Timesheets` | `Requests: Regularizations / WFH / OT / Shift Swaps`)
   - `/hr/shifts` (Tabbed Hub: `Roster Planner` with **overlaid approved PTO & Holidays badges** | `Shift Templates` | `Open Shifts`)
   - Move `Attendance Policies`, `Verification Masters (Geo/IP/QR/Site)`, `Biometric Devices`, and `Kiosk Setup` into **Settings → Time & Attendance**.
2. **Collapse 10 Employee Attendance Links → 1 Single `/me/attendance` Hub** (`Today & Log` | `Timesheet & Daily Report` | `My Shift & Swaps` | `My Requests: Regularization / WFH / OT`) and **5 Employee Leave Links → 1 Single `/me/leave` Hub** (`My Time Off & Future Calculator` | `Team "Who's Out" Calendar` | `Comp-Off & Policy`).
3. **Auto-Sync Approved Time & Leave to Payroll (Gusto Pattern):** Replace manual "Lock Attendance" clicks with a live **Pre-Payroll Time Readiness Banner** inside Payroll Step 1 that shows `"42/45 timesheets approved · 3 pending exceptions — [Approve All & Sync]"` right inside the payroll flow.

---

### Domain 3: Payroll Execution (Step Count, Automation, Statutory Compliance, Error Checks & Payslip UX)

> **CRITICAL FINDING:** Payroll is the **single highest-impact simplification opportunity** in MasterHRMS. Today, MasterHRMS has **34 sidebar links**, **39 `page.tsx` routes**, **3 competing landing pages**, **2 completely separate payroll execution engines**, and **3 separate payroll configuration UIs**.

#### How Gusto & BambooHR Execute (2025–2026 Gold Standard)
- **Gusto's 3-Step Zero-Friction Regular Payroll Flow:**
  - **Step 1 — Hours & Earnings:** Clean inline spreadsheet table. Salaried employees are **pre-populated automatically**. Hourly hours & overtime **auto-sync** from Time Tracking. One-time bonuses, commissions, or reimbursements are edited inline (or via Bulk Edit) — no jumping to a separate "Variable Inputs" page.
  - **Step 2 — Time Off:** Approved PTO/sick hours auto-populate; quick inline adjustment if needed.
  - **Step 3 — Review & Submit:** Single clear summary showing Total Cash Required (bank debit), Employee Net Pay, Employee Taxes/Deductions, and Employer Taxes. Proactive **Smart Anomaly Alerts** (*"Review unusual payroll entries"* comparing historical pay/hour trends) and **Hard Blockers** (missing bank/tax ID) sit right on this screen. One click on **Submit Payroll** automatically executes bank direct deposit, tax remittance/filings, GL sync, and digital payslip publishing.
- **Gusto AutoPilot® & 2025–2026 Innovations:**
  - Processes regular payroll automatically **1 day before deadline** using defaults, then emails admins with a **24-hour cancel/edit safety window**.
  - **Automated Payment Routing (2025–2026):** Automatically detects failed direct deposits when an employee changes bank accounts and reroutes funds to the newly verified account.
  - **Gusto Wallet / Employee Payslip UX:** Transparent gross-to-net visual breakdown, multi-bank paycheck splitting, early direct deposit (up to 2 days early), and instant W-2/paystub archive.
- **BambooHR Payroll + 2026 Bamboo AI Payroll Assistant:**
  - Syncs HR changes (promotions, raises, new hires, PTO) natively into the open pay run.
  - **Bamboo AI Payroll Assistant (2026):** Converts Payroll Reminders into **1-click suggested pay actions** (Accept / Edit / Dismiss) and runs automated **period-to-period variance & anomaly detection** before approval.

#### MasterHRMS Actual Implementation — Architectural Sprawl & Engine Duplication (Verified in Code)
Inspecting MasterHRMS's actual payroll codebase reveals a severe **"two systems bolted together"** problem:

1. **THREE Competing Payroll Landing Pages in the Same Sidebar (`hr-sidebar.ts#L251-L253`):**
   - `Payroll Home` (`/hr/payroll/dashboard` → `PayrollDashboardView`, 1,332 lines, queries `paydeskApi.getHome()` + `/dashboard/payroll`)
   - `Payroll Hub` (`/hr/payroll` → `HrPayrollOverviewPage`, 424 lines, queries `/api/payroll/runs`)
   - `Payroll Command Hub` (`/hr/payroll/command-hub` → `PayrollCommandHubPage`, 789 lines, queries `/api/payroll/cycles`)
2. **TWO Conflicting Payroll Execution Engines:**
   - **Engine A — 16-Stage Lifecycle Command Hub (`CMS/src/app/(workspace)/hr/payroll/command-hub/page.tsx`):**
     - Uses `/api/payroll/cycles`.
     - Displays an intimidating **16-box grid stepper** (`16-Stage Monthly Payroll Lifecycle Stepper`, lines 441–489).
     - Requires **6 sequential manual clicks** (`Initialize Period (Stage 1)` → `Lock Attendance & Leave (Stages 3–4)` → `Execute Batch Calculation (Stages 5–10)` → `Submit for Finance Authorization (Stage 12a)` → `Approve Payroll` → `Execute Finalization & Ledger Commit (Stage 13)`).
     - **Verified Live UX Bug (Line 60):** Hardcodes `const [selectedMonth, setSelectedMonth] = useState<number>(10);` (always opens on October instead of the current month!).
   - **Engine B — Paydesk Runs Flow (`CMS/src/app/(workspace)/hr/payroll/runs/page.tsx` [1,306 lines] + `runs/[id]/page.tsx` [2,111 lines]):**
     - Uses `/api/v1/hr/payroll/runs` + `paydeskApi`.
     - Includes genuinely strong modern components (`PayRunStageBar`, `MoM Variance Bridge`, `Variance Inspector Drawer`, `Blocked Transfers Auto-Exclusion to Off-Cycle`, `2FA Approve & Release`, `Payroll Autopilot` at `/hr/payroll/autopilot` with 8 automated pre-checks!).
     - **Still Over-Fragmented:** Its `PayRunStageBar` (`CMS/src/components/payroll-ui/PayRunStageBar.tsx#L17-L48`) bounces HR across **5 separate full-page URLs**: `1. Prepare (/hr/payroll/dashboard)` → `2. Collect Inputs (/hr/payroll/variable-inputs)` → `3. Review & Approve (/hr/payroll/runs → /hr/payroll/runs/[id])` → `4. Pay (/hr/payroll/disbursements)` → `5. Payslips (/hr/payroll/payslips)`.
3. **THREE Overlapping Payroll Configuration Pages:**
   - `/hr/payroll/setup` (`HrPayrollSetupPage`, 299 lines — saves to `/api/hr/payroll/settings`)
   - `/hr/payroll/settings` (`HrPayrollSettingsPage`, 1,204 lines — All-India 36-Jurisdiction registry, saves to `/api/hr/payroll/settings`)
   - `/hr/settings?tab=salary-settings` (`HrSettingsPage` — a third separate form for DA/HRA/PF/ESI/PT/Cutoff Day!)
4. **34 Sidebar Links Under Payroll Management (`hr-sidebar.ts#L251-L284`):** Exposes operational actions, masters, calculators, compliance registers, billing, bank accounts, and settings all flat in one giant 34-item accordion.
5. **Employee Payslip UX (`/me/payroll/payslips/page.tsx`, 1,098 lines) — Hidden Gem, Buried in 8 Links:**
   - MasterHRMS's employee payslip screen is actually **ahead of BambooHR** on explainability — it includes a 12-month history strip with `Bonus` / `Revision +%` badges, `ExplainabilityStrip`, PDF/Excel downloads, Tax view toggle, and an **AI Payslip Q&A Drawer** (`QUICK_AI_PROMPTS`)!
   - **Friction:** Instead of putting all employee pay tools into one clean `My Pay` hub like Gusto, MasterHRMS splits employee pay across **8 separate sidebar links** (`My Payslips`, `My Salary Structure`, `My Salary Revisions`, `My Claims & Loans`, `My Tax Declarations`, `My Form 16 & Statutory`, `My Earned Wage Access`, `My Benefits & ESOPs`). Also lacks Gusto's **Multi-Bank Paycheck Split** and **Upcoming Paycheck Preview** before payday.

#### Concrete 3-Step Unified Payroll Wizard Blueprint (Gusto Simplicity + India Statutory Power)
Retire the 16-stage Command Hub as a separate UI (keep its cryptographic SHA-256 seal, 16 anomaly checks, and GL posting **under the hood**!) and unify `/hr/payroll` into **1 Payroll Hub with 4 Tabs** (`Run Payroll` | `Pay History & Off-Cycle` | `People & Compensation` | `Compliance & Payouts`), centered on a **3-Step Guided Wizard** inside a single route (`/hr/payroll/run/[id]`):

| Unified Wizard Step | What Happens Automatically (Zero Clicks) | What HR Does (1 Screen, Zero Page Hops) | Under-the-Hood Engine Consolidated |
| --- | --- | --- | --- |
| **Step 1: Verify Inputs & Hours** | Auto-creates current-month draft (no "Initialize Stage 1" button); auto-syncs approved attendance, LOP, overtime, approved reimbursements, loans, joiner/leaver proration, and tax declarations. | Inline editable grid (Gusto spreadsheet style) for variable bonuses/arrears/LOP overrides + inline alert chip for pending timesheet/leave approvals (`Approve & Sync` in drawer). | Merges `Attendance Lock (Stages 3–4)` + `/hr/payroll/variable-inputs` + `Run Sync Agent`. |
| **Step 2: Review Anomalies & Statutory** | Runs all 16 variance checks + MoM bridge + EPF/ESIC/PT/TDS calculation automatically in real time as inputs change. | Shows Gusto/BambooHR-style **"Needs Review" Exception Strip** (e.g., `2 Net Pay Spikes >15%`, `1 Missing Bank IFSC — [Move to Off-Cycle]`) + Department Cost Summary + 1-click drill-in drawer per employee. | Merges `Batch Calc (Stages 5–10)` + `Stage 11 Variance Gate` + `runs/[id]/bridge` + `What-If Simulator`. |
| **Step 3: Approve & Disburse** | Pre-validates bank balance & cutoff clock; generates NEFT/HDFC CMS file, GL journal draft, EPF/ESIC/TDS statutory registers, and SHA-256 seal. | Single primary CTA: **Approve & Release Payroll** (with optional Dual HR/Finance Sign-Off + 2FA OTP modal). Auto-triggers bank payout routing, GL sync, and ESS payslip release (with scheduled release option). | Merges `Stage 12a/12b Approval` + `Stage 13 Finalize` + `/hr/payroll/disbursements` + `/hr/payroll/payslips` + `/hr/payroll/accounting-sync`. |
| **Zero-Click Option: True AutoPilot** | Runs Steps 1–3 automatically **T-1 day before cutoff** when zero hard blockers & variance < threshold (`variancePauseThresholdPct`), notifying HR/Finance with a **24-hour Cancel/Edit Safety Window** (Gusto AutoPilot model). | Zero clicks unless paused by an anomaly alert! | Upgrades `/hr/payroll/autopilot` from a pre-check logger to true end-to-end scheduled execution. |

---

### Domain 4: Recruitment, Performance, Training, Assets & Offboarding / Exit Checklist

#### How BambooHR & Gusto Execute (2025–2026 Gold Standard)
- **Recruitment (ATS):** Both platforms keep Hiring to **1 single top-level nav item** (`Hiring`). Job postings, candidate funnel, interview scorecards, self-scheduling links, and e-sign offer letters live inside one tabbed workspace. Accepting an offer triggers **1-click Hire → Onboarding** (auto-carrying candidate data into the employee record, background check via Checkr, and onboarding packet). Neither platform exposes 7 separate admin sidebar links for `Job Categories`, `Job Types`, `Job Locations`, `Candidate Sources`, `Interview Types`, and `Interview Rounds` — those are inline dropdown/settings lists!
- **Performance Reviews:** BambooHR lets HR decouple **Continuous Feedback** (e.g., 4-month cadence) from **Formal Reviews** (e.g., 6-month cadence) with up to 30 custom questions and clean goal cards tied directly to the Employee Profile. Gusto embeds Self + Manager Reviews, OKRs, and 360 Feedback inside a single clean module.
- **Training & Assets:** BambooHR keeps Training/Certifications and Assigned Assets as **lightweight tabs directly inside the Employee Profile** (and links asset handouts/returns directly into Onboarding/Offboarding checklists), avoiding bloated separate sub-menus for simple compliance tracking.
- **Offboarding & Exit Clearance (Gusto's Gold-Standard 4-Click Dismissal Flow):**
  1. Open Employee Profile → click **Terminate / Offboard Employee**.
  2. Enter Last Working Day, Termination Type, and Reason.
  3. System **automatically** surfaces state/statutory compliance paperwork, generates a **visual tile-based Offboarding Checklist** (IT revocation, asset return, exit interview, benefits transition) delegated to owners, and
  4. Immediately prompts to run **Final Paycheck (F&F)** with auto-calculated prorated wages, accrued PTO payout, and statutory gratuity/severance — all inside one connected flow!

#### MasterHRMS Actual Implementation (Verified in Code)
- **Recruitment Sprawl (`23` HR sidebar links / `33` `page.tsx` routes):**
  - Look at `CMS/src/nav/hr-sidebar.ts#L160-L185`: **7 dedicated pages/sidebar links just for Recruitment lookup masters**: `Job Categories`, `Job Types`, `Job Locations`, `Candidate Sources`, `Interview Types`, `Interview Rounds`, `Offer Templates` — PLUS `Career Site` AND a separate `Career Page SEO` link over in `Organization Structure` (`/hr/organization/career-page-seo`)!
  - Even though `/hr/recruitment/page.tsx` already has an overview hub (`Overview | Jobs | Candidates | Interviews & Offers | Modules`), all 23 sub-routes remain expanded in the sidebar.
- **Performance Sprawl (`11` HR links / `13` routes + `6` ESS links):**
  - Look at `hr-sidebar.ts#L209-L222`: `Indicator Categories` and `Review Indicators` occupy 2 separate sidebar links; `Employee Reviews`, `Schedule Reviews`, `Review Cycles`, and `Appraisal Cycles & 9-Box` are 4 overlapping pages!
  - In ESS (`employee-sidebar.ts#L173-L183`), employees see BOTH `My Appraisals & 360°`, `Appraisal Cycles`, `Performance Rubrics`, AND `My Performance Reviews` — 4 confusingly named links for essentially the same workflow.
- **Training & LMS (`7` HR links / `10` routes + `4` ESS links):**
  - MasterHRMS **outperforms BambooHR & Gusto** functionally here (true Programs, Sessions, Enrollments, Certifications), but duplicates routes (`Training Overview` `/hr/training` vs `Training Dashboard` `/hr/training/employee-trainings/dashboard`, plus `/hr/training/trainings` vs `/hr/training/employee-trainings`, and exposes `Training Types` as a top-level sidebar page).
- **Assets (`4` HR links + `5` ESS links):**
  - MasterHRMS **outperforms BambooHR & Gusto** functionally (full Asset Register, Depreciation, Maintenance, Warranty, Disposal).
  - **Bizarre ESS Sprawl (`employee-sidebar.ts#L211-L219`):** Employees have **5 asset sidebar links** including **`Asset Valuation` (`/me/assets/depreciations`)** and **`Equipment Catalog` (`/me/assets/types`)** — internal Finance/IT depreciation schedules should NEVER be exposed as primary Employee Self-Service menu items!
- **Fragmented Offboarding & Exit Flow (`5` Disconnected Pages):**
  - Unlike Gusto's single connected **Employee → Offboard → Checklist → Final Pay** flow, MasterHRMS splits offboarding across **5 separate routes**:
    1. `/hr/lifecycle/resignations` (Employee resignation approval)
    2. `/hr/lifecycle/notice-period` (Notice period tracking)
    3. `/hr/lifecycle/terminations` (Involuntary termination)
    4. `/hr/lifecycle/exits` (`HrExitsPage`, 301 lines — Department clearance checklist + **great India Labour Code 2020 Gratuity 50% Wage Base F&F Preview!**)
    5. `/hr/lifecycle/exit-intelligence` (Exit 2.0 & Alumni addon)
    6. **AND THEN** HR must navigate all the way to `Finance & Assets → Payroll Management → Final Pay (F&F)` (`/hr/payroll/final-pay`) to actually settle and pay the departing employee!
  - Furthermore, on `/hr/lifecycle/exits`, the clearance checklist opens in a narrow modal (`max-w-lg`) with simple checkboxes rather than BambooHR's multi-owner tile-based task delegation (auto-assigning laptop return to IT, access revocation to Admin, expense clearance to Finance, exit interview to HR) with automatic F&F handoff button (`"Generate Final Pay Run →"`).

#### Gaps & Upgrade Patterns (Domain 4)
1. **Collapse 23 Recruitment Links → 1 Unified ATS Workspace (`/hr/recruitment`)** with 5 tabs (`Jobs` | `Pipeline & Candidates` | `Interviews & Assessments` | `Offers` | `Sourcing & Referrals`) and move all 8 lookup/template/career-site masters (`Job Categories/Types/Locations`, `Candidate Sources`, `Interview Types/Rounds`, `Offer Templates`, `Career Site + SEO`) into **Settings → Recruitment**.
2. **Build Gusto-Style Connected 1-Flow Offboarding Drawer/Wizard:** Add a prominent **`Initiate Offboarding`** action directly on `/hr/employees/[id]` that merges Resignation/Termination + Notice Period + Auto-Generated Multi-Department Tile Checklist (IT/Assets/Finance/HR with owners & due dates) + **1-Click "Launch F&F Settlement"** button that feeds directly into `/hr/payroll/off-cycle?type=final_pay&exitId=...`. Collapse 5 Exit pages into **1 `/hr/lifecycle/exits` Hub**.
3. **Clean Up ESS Assets & Performance Menus:** Collapse 5 ESS Asset links into **1 `/me/assets` page** (`My Assigned Assets` + `Request Equipment` drawer — remove `Asset Valuation / Depreciations` from employee sidebar!). Collapse 6 ESS Performance links into **1 `/me/performance` hub** (`Goals & OKRs` | `My Reviews & 360°` | `Skills & Career`).
4. **Consolidate Performance & Training Admin Hubs:** Collapse 11 HR Performance links → **1 `/hr/performance` hub** (`Cycles & Appraisals` | `Goals & OKRs` | `Reviews & Calibration` | `Feedback & PIP`, moving `Indicators` & `Indicator Categories` into Settings); collapse 7 HR Training links → **1 `/hr/training` hub** (`Enrollments` | `Programs & Sessions` | `Certifications`, retiring duplicate dashboard/types pages).

---

### Domain 5: Employee Self-Service (ESS) UX & Settings / Admin Information Architecture

#### How BambooHR & Gusto Eliminate Page Sprawl (The Structural Secret)
Both platforms adhere to **three strict IA laws** that MasterHRMS currently violates:

1. **Law 1 — Strict Separation of "Daily Work" vs. "One-Time Configuration":**
   - In BambooHR, **zero** setup/master pages (`Leave Types`, `Departments`, `Locations`, `Document Categories`, `Checklist Templates`, `Approval Chains`, `Email Alerts`, `Access Levels`, `Custom Fields`) appear in the primary sidebar. Every single one lives behind **one Settings Gear icon** inside a persistent 2-column Settings shell (`Left Sub-Nav Categories` + `Right Content Canvas`).
   - In Gusto, the entire left sidebar is flat (~8–10 links). Settings lives under **one `Settings` tab** cleanly subdivided into `Company & Locations`, `Customization`, `Admins & Permissions`, `Bank & Billing`, `Tax & Compliance`, and `Integrations`.
2. **Law 2 — Employee-Centric Hubs (≤ 7 Top-Level ESS Links):**
   - BambooHR's employee portal has **5–6 links** because the employee's personal life lives inside **`My Info`** (tabs) and **`Home`** (actionable widgets: `Needs Your Attention`, `Who's Out`, `Time Off Balance + Quick Request`, `Celebrations`, `Company Announcements`, `Ask BambooHR AI`).
   - Gusto's employee portal has **6–7 links** (`Home`, `Pay`, `Time off`, `Documents`, `Benefits`, `Job & pay`, `Personal details`) and uses a **Role Switcher** (`Switch to Admin` ↔ `Switch to Employee`) instead of duplicating menus across portals.
3. **Law 3 — Embedded Conversational AI (`Ask BambooHR` & `Gusto Gus`) for Zero-Click Lookup:**
   - Instead of forcing employees to click through 10 policy/balance/document pages, both 2025–2026 platforms provide an omnipresent AI bar that answers `"How many sick days do I have left?"`, `"Why did my tax change?"`, or `"Download my latest payslip"` with permission-aware live data.

#### MasterHRMS Actual Implementation — Exact Sprawl & Duplication Audit (Verified in Code)
1. **Three Conflicting Admin Settings Consoles:**
   - **Console 1 — HR Settings Hub (`CMS/src/app/(workspace)/hr/settings/page.tsx`, 3,073 lines!):** Actually adopts BambooHR's 2-column `SharedSettingsShell` with 15 sections (`organization`, `company-profile`, `workspace-branding`, `workspace`, `system-settings`, `leave-types`, `departments`, `approvals`, `salary-settings`, `invoice-settings`, `custom-fields`, `config-hub`, `ai-settings`, `security`, `email`), **YET** almost every one of those sections ALSO exists as a separate sidebar page elsewhere!
   - **Console 2 — Tenant Workspace Settings (`CMS/src/app/(workspace)/tenant/settings/page.tsx`):** Wraps `HzSettingsOverview` (card directory of 18 categories) + `TenantSystemSettingsConsole` + `RetailSettingsOperationsTab` — AND links users *back* out to `/hr/settings?tab=company-profile`, `/tenant/roles`, `/hr/organization/departments`, `/hr/attendance/shifts`, `/tenant/subscription`!
   - **Console 3 — Tenant HRM Setup (`CMS/src/app/(workspace)/tenant/hrm-setup/page.tsx`):** Renders `TenantSystemSettingsConsole mode="hrm-setup"` — a third overlapping setup route, alongside standalone pages `/tenant/modules`, `/tenant/domain`, `/tenant/mail-settings`, `/tenant/mail-templates`, `/tenant/onboarding`, `/hr/settings/hr-policies`, `/hr/settings/reminders`, `/hr/payroll/setup`, and `/hr/payroll/settings`!
2. **Exact Verified Duplicate / Redundant Links Inside Sidebars:**
   - **Employee Sidebar (`employee-sidebar.ts`, 87 links):**
     - `My Awards` (`/me/awards`) **AND** `Lifecycle Awards` (`/me/lifecycle/awards`) — adjacent duplicates (`L159-L160`)!
     - `My Profile Card` (`/me/profile`) **AND** `My Profile & Account` (`/me/account`) **AND** `My Preferences` (`/me/settings`) **AND** `Device & Browser Permissions` (`/me/permissions`) — 4 separate pages for Account/Profile (`L248-L253`)!
     - `My Attendance` (`/me/attendance/records`), `My Attendance Requests` (`/me/attendance/requests`), AND `My Regularizations` (`/me/attendance/regularizations`) — overlapping attendance correction pages!
     - `My Meetings` (`/me/meetings`), `Meeting Hub` (`/meeting-hub`), AND `My Video Meetings` (`/me/zoom-meetings`) — 3 separate meeting links!
   - **HR Sidebar (`hr-sidebar.ts`, 176 links):**
     - `Payroll Home` (`/hr/payroll/dashboard`), `Payroll Hub` (`/hr/payroll`), `Payroll Command Hub` (`/hr/payroll/command-hub`) — 3 competing payroll entry points!
     - `Payroll Setup` (`/hr/payroll/setup`) **AND** `Payroll Settings` (`/hr/payroll/settings`) — both save to `/api/hr/payroll/settings`!
     - `Onboarding` (`/hr/recruitment/onboarding`) **AND** `Candidate Onboarding` (`/hr/recruitment/candidate-onboarding`) — identical component (`onboarding/page.tsx` literally re-exports `candidate-onboarding/page.tsx`)!
     - `Training Overview` (`/hr/training`) **AND** `Training Dashboard` (`/hr/training/employee-trainings/dashboard`)!
     - `Career Site` (`/hr/recruitment/career-site`) **AND** `Career Page SEO` (`/hr/organization/career-page-seo`) split into two different top-level sections!
     - **24+ Standalone Master-Type/Category/Template Pages** cluttering daily HR navigation (`branches`, `departments`, `designations`, `document-types`, `award-types`, `certificate-templates`, `certificate-branding`, `attendance/policies`, `attendance/verification`, `leave/types`, `leave/policies`, `job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`, `offer-templates`, `onboarding-checklists`, `check-items`, `indicator-categories`, `indicators`, `training/types`, `assets/types`, `documents/categories`, `documents/contract-templates`, `documents/templates`, `meetings/rooms`, `meetings/types`).
   - **Tenant Admin Sidebar (`tenant-sidebar.ts`, 375 links!):**
     - Duplicates the **entire HR sidebar tree** inline under `HR & People` (even adding extra orphan paths like `/provident-fund` and `/disposal`!), PLUS 15 `Module Dashboards`, PLUS full ERP/CRM/POS/Accounting/Support/Admin trees — creating a 375-link cognitive wall!

---

## 3. Touchpoint & Click-Count Comparison Matrix (Core Workflows)

| Core Workflow | **BambooHR / Gusto Clicks & Screens** | **MasterHRMS Current Clicks & Screens** | **Proposed MasterHRMS Target (Post-Upgrade)** | Click Reduction |
| --- | --- | --- | --- | --- |
| **1. Onboard New Employee (HR Effort)** | **Gusto:** `People → Add Employee` → 4–5 fields → `Send Invite` (**~5 clicks, 1 modal**, <90 sec; employee self-enters rest) | `/hr/employees` → `/hr/employees/new` (5-step wizard: ~35+ manual fields) → navigate to `/hr/recruitment/candidate-onboarding` → modal to assign checklist + buddy (**~25+ clicks, 2 routes + 5 steps**) | `/hr/employees` → `Quick Invite` modal (5 fields + auto-attached role onboarding packet) → Employee completes self-onboarding on `/me/onboarding` (**~5 clicks, 1 modal**) | **-80% clicks** |
| **2. Monthly Regular Payroll Run** | **Gusto:** `Run Payroll` → Step 1 `Save & Continue` → Step 2 `Save & Continue` → Step 3 `Submit Payroll` (**3–4 clicks, 1 wizard**, or **0 clicks on AutoPilot**) | **Command Hub:** Select month (must change from hardcoded Oct!) → `Initialize` → `Lock Attendance` → `Calculate` → `Submit Review` → `Finance Approve` → `Finalize` → navigate to `/disbursements` & `/payslips` (**10–14 clicks, 3 routes, 16-stage wall**) OR **Paydesk Runs:** 5-route `PayRunStageBar` bounce (**9–12 clicks, 5 routes**) | **Unified 3-Step Payroll Wizard** (`/hr/payroll/run/[id]`): `1. Verify Inputs` → `2. Review Anomalies` → `3. Approve & Release` (**3–4 clicks, 1 route**, or **0 clicks on true AutoPilot**) | **-70% to -100% clicks** |
| **3. Employee Apply Leave + Manager Approve** | **BambooHR:** Home widget `Request Time Off` → dates/type (live future balance calc) → Submit (**3 clicks**). Manager clicks `Approve` in Home `Needs Your Attention` (**1 click**). | Employee has quick modal on `/me/dashboard` (**4 clicks**) OR navigates 5 separate `/me/leave/*` pages to check balance, team calendar, policy, then apply (**7–9 clicks**). Manager navigates `/me/approvals` or `/hr/leave/applications` (**3–4 clicks**). | Keep Home quick-apply + consolidate `/me/leave` into 1 screen with inline **Future Balance Projector + Team "Who's Out" preview** (**3 clicks**); add 1-click inline Approve/Reject card on Manager/HR Home (**1 click**). | **-55% clicks** |
| **4. Setup Leave Type + Policy + Shift** | **BambooHR:** `Settings Gear` → `Time Off` / `Time Tracking` (**1 hub, 2 clicks between sub-tabs**) | Bounce across 4+ separate sidebar pages: `/hr/leave/types` → `/hr/leave/policies` → `/hr/organization/holidays` → `/hr/attendance/shifts` → `/hr/attendance/policies` (**5 full page loads, 3 sidebar sections**) | Single **Settings Hub** (`/settings` → `Time & Leave` tab with sub-sections: Shifts, Attendance Rules, Leave Types & Policies, Holidays) (**1 hub, 0 sidebar hunts**) | **-70% page hops** |
| **5. Employee Offboarding to Final Pay (F&F)** | **Gusto:** `Employee Profile → Terminate` → enter date/reason → auto-checklist + `Run Final Payroll` (**4–5 clicks, 1 connected flow**) | Jump across `/hr/lifecycle/resignations` → `/hr/lifecycle/notice-period` → `/hr/lifecycle/exits` (checklist modal + finalize) → navigate to `/hr/payroll/final-pay` → run payout (**12–15 clicks, 4–5 routes**) | Employee Profile → `Initiate Offboarding` → auto-routed department clearance tiles + 1-click `Generate Final Pay Run` handoff (**4–5 clicks, 1 connected flow**) | **-68% clicks** |

---

## 4. Where MasterHRMS Already Outperforms BambooHR & Gusto (Preserve & Amplify!)

Do **not** strip away MasterHRMS's genuine competitive moats during simplification — instead, surface them cleanly inside simpler shells:

1. **All-India 36-Jurisdiction Statutory Engine & Labour Code Compliance:** Native EPF/EPS/EDLI, ESIC, 36-State Professional Tax & LWF registry (`/hr/payroll/settings`), Old vs. New Tax Regime TDS + Form 16, Statutory Registers (Forms U/V/W/X/S), Labour Code 2020 Gratuity 50% Wage Base F&F preview (`/hr/lifecycle/exits`), POSH, and CLRA. Neither BambooHR nor Gusto offers native Indian payroll.
2. **Paydesk Explainability & Employee AI Payslip Q&A (`/me/payroll/payslips`):** The existing `ExplainabilityStrip`, MoM Variance Bridge, `Bonus`/`Revision +%` history pills, and interactive AI Payslip explainer already match or exceed BambooHR/Gusto on payslip transparency.
3. **Enterprise Attendance Hardware & Field Operations:** Biometric device sync, Geo/IP/QR/Site verification masters, Selfie attendance, Shop-Floor Kiosk, Shift Swaps, Regularizations, and Field SOS/Sales Ops.
4. **Native LMS, Full Asset Register with Depreciation, and Integrated ERP/Accounting GL Sync:** Both BambooHR and Gusto rely on third-party integrations for LMS, fixed-asset depreciation, and deep general ledger posting; MasterHRMS has all three natively built in.

---

## 5. Prioritized Upgrade Roadmap for MasterHRMS

### Priority 0 (P0 — Immediate Structural & Quick Wins, Weeks 1–2)
1. **Unify Payroll Into ONE Engine & ONE 3-Step Wizard (Kill Dual-Engine Confusion):**
   - **Retire** `/hr/payroll/command-hub` as a separate 16-stage UI (fix the hardcoded `selectedMonth = 10` bug immediately if kept temporarily, then fold its SHA-256 seal, 16 anomaly rules, and GL commit directly into `/api/v1/hr/payroll/runs`).
   - **Merge** `/hr/payroll`, `/hr/payroll/dashboard`, and `/hr/payroll/command-hub` into **one `/hr/payroll` Command Dashboard** with a prominent **`Run [Current Month] Payroll`** CTA launching the **3-Step Single-Route Wizard** (`1. Inputs & Hours` → `2. Review & Anomalies` → `3. Approve & Release`).
   - **Collapse** the 34 Payroll sidebar links down to **5 clean links** (`Run Payroll`, `Pay History & Off-Cycle`, `Compensation & Salaries`, `Statutory & Tax`, `Payroll Settings` → inside Settings Hub).
   - **Merge** `/hr/payroll/setup`, `/hr/payroll/settings`, and `/hr/settings?tab=salary-settings` into **one single Payroll Settings tab** inside the unified Settings Hub.
2. **Fix Immediate Sidebar Duplicates & Leaked Admin Routes (Zero-Risk Cleanup):**
   - Remove duplicate `/me/lifecycle/awards` (keep `/me/awards`).
   - Remove `/me/assets/depreciations` and `/me/assets/types` from Employee Sidebar.
   - Collapse `/me/profile`, `/me/account`, `/me/settings`, `/me/permissions` into **one `/me/account` hub** (with `Profile | Security & Linked Accounts | Preferences & Notifications` tabs).
   - Retire alias link `/hr/recruitment/onboarding` (identical to `candidate-onboarding`) and merge `/hr/attendance` vs `/hr/attendance/records`, `/hr/attendance/timesheet` vs `/hr/attendance/timesheets`, and `/hr/training/trainings` vs `/hr/training/employee-trainings`.
3. **Consolidate All Master Data & Settings Into BambooHR's Single Settings Gear Hub:**
   - Unify `/tenant/settings`, `/tenant/hrm-setup`, `/hr/settings`, `/hr/settings/hr-policies`, `/hr/settings/reminders`, `/hr/payroll/setup`, `/hr/payroll/settings`, `/tenant/mail-settings`, and `/tenant/mail-templates` into **ONE Role-Scoped Settings Hub (`/settings`)** with a persistent left sub-nav (`Company & Branding` | `Organization & Masters` | `Users & Access Levels` | `Time, Shifts & Leave` | `Payroll & Statutory` | `Hiring, Onboarding & Exit Templates` | `Performance & Training Masters` | `Approvals & Automations` | `Documents & Email Templates` | `Integrations & Billing`).
   - Remove all **24+ standalone `*-types`, `*-categories`, `*-templates`, `*-policies` links** from the daily HR sidebar (retain Next.js redirects to `/settings?section=...` so zero bookmarks break).

### Priority 1 (P1 — High-Impact UX Simplification, Weeks 3–5)
4. **Slash Sidebar Bloat to BambooHR/Gusto Proportions:**
   - **HR Sidebar:** Reduce from **176 links → ~18–22 clean top-level/hub links** across 6 domains (`Home & Approvals`, `People & Org`, `Time & Leave`, `Payroll & Benefits`, `Hiring & Performance`, `Training, Assets & Docs`, `Reports & AI`, plus bottom `Settings` gear).
   - **Employee Sidebar (ESS):** Reduce from **87 links → 7 clean BambooHR/Gusto-style hubs**:
     1. `Home` (`/me/dashboard` — Check-In, "Needs Your Attention" approvals, "Who's Out", Quick Leave, Announcements)
     2. `My Info` (`/me/profile` — Personal, Job, Org Chart, Assets, Lifecycle, Account Settings)
     3. `My Time` (`/me/time` — Tabbed: Attendance & Punch | Timesheet | Shift & Swaps | Leave & Future Calculator | Team Calendar)
     4. `My Pay & Benefits` (`/me/pay` — Tabbed: Payslips & AI Explainer | Salary & Revisions | Tax & Form 16 | Claims, Loans & EWA | Benefits)
     5. `My Growth` (`/me/growth` — Tabbed: Goals & OKRs | Reviews & 360° | Learning & Certifications | Internal Jobs & Referrals)
     6. `People & Docs` (`/me/people` — Tabbed: Colleague Directory | Org Chart | My Documents & Letters | Helpdesk & POSH)
     7. `Apps` (Chat, Calendar, To-do, Meetings)
   - **Tenant Admin Sidebar:** Replace the **375-link monolith** with a **Gusto-style Workspace Switcher** (`Admin Console` ↔ `HR Workspace` ↔ `ERP/Commerce` ↔ `My Employee View`) so no user ever scrolls through 375 links at once!
5. **Ship Gusto-Style 4-Field Quick Hire + New-Hire Self-Onboarding Portal:**
   - Add a 5-field `Quick Invite & Self-Onboard` default modal on `/hr/employees` and build a guided `/me/onboarding` wizard for new joiners (KYC, bank details, emergency contacts, e-signatures, buddy intro).
   - Auto-trigger role-based onboarding task checklists (HR + IT + Manager + Buddy) on hire creation (BambooHR pattern).
6. **Ship Connected 1-Flow Offboarding → Final Pay (Gusto Pattern) & Slim Employee 360 Profile:**
   - Add `Initiate Offboarding` directly on `/hr/employees/[id]`, converting exit clearances into owner-assigned visual tiles with a **1-click `"Create Final Pay (F&F) Run"`** handoff directly to Payroll.
   - Refactor `/hr/employees/[id]` from **17 horizontal tabs → 7 primary tabs + `More ▾` dropdown** + add persistent **"View in Org Chart"** jump links on directory rows and profile cards.

### Priority 2 (P2 — 2026 Competitive Differentiators, Weeks 6–8)
7. **Upgrade Payroll Autopilot to True Zero-Click Execution + 24-Hour Safety Net:**
   - Extend `/hr/payroll/autopilot` so enabled tenants automatically execute the 3-step run at `T-1 day` (when blocker count = 0 and variance < threshold), sending a summary alert with a **1-click `"Pause / Edit Run (24h window)"`** override (Gusto AutoPilot® parity) plus **automatic retry/rerouting** when an employee updates a failed bank account.
8. **Add Bamboo AI "Suggested Pay Actions" & Omnipresent Ask-HR Command Bar:**
   - Surface MasterHRMS's existing AI Assistant + HR Reminder rules (`hr/settings/reminders`) as **1-click actionable cards inside Payroll Step 1** (e.g., *"Priya's probation ended Dec 10 — apply confirmed salary revision? [Accept / Edit / Dismiss]"* — BambooHR 2026 Payroll Assistant parity) and an omnipresent `Cmd+K` / Ask-HR drawer for employees to query leave balances, policies, payslips, and org charts in natural language.
9. **Add Gusto-Style Multi-Account Paycheck Splitting, Future Time-Off Balance Calculator & Lifetime Alumni Portal:**
   - Allow employees to split net pay across 2+ bank accounts (or savings/EWA goal), calculate projected leave balances for any future date before applying, and retain read-only post-exit login for payslips, Form 16, and relieving letters.
