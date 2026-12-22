# BENCH-2: Competitive Deep-Dive — Zoho People & Zoho Payroll (2025–2026) vs MasterHRMS

**Date:** 2026-12-22  
**Benchmark Owner:** `bench-2`  
**Competitor Stack Analyzed:** **Zoho People** (Core HR, Onboarding, Attendance/Shifts, Leave, LMS, Performance/OKRs, Exit, ESS & Unified Settings) + **Zoho Payroll** (India/Global Payroll Execution, Statutory Compliance, ESS Tax/Payslips & Guided Setup) + **Zoho Recruit** (ATS handoff)  
**Target Codebase Verified Against:** `C:\Users\TSV Global Solutions\Documents\hrms` (`CMS/src/nav/hr-sidebar.ts`, `CMS/src/nav/employee-sidebar.ts`, `CMS/src/nav/tenant-sidebar.ts`, and live page implementations under `CMS/src/app/(workspace)/`)

---

## 1. Executive Summary & Architectural Scorecard

Zoho People + Zoho Payroll is the closest structural peer to MasterHRMS in the Indian & mid-market global HRMS market: both target SME-to-mid-enterprise multi-location organizations, support Indian statutory payroll (EPF, ESIC, PT, LWF, TDS/Form 16), and span full hire-to-retire operations.

However, the two platforms represent **opposite extremes of Information Architecture (IA)**:
- **Zoho People & Zoho Payroll** win decisively on **modularity, clean IA, guided workflows, LMS depth, and low cognitive load**:
  - Zoho People enforces a clean **Operations vs. Settings** split, a **Manage Services** toggle hub (turn individual HR modules on/off, rename, and reorder navigation), a **Global Settings Search**, and a **3-Space ESS model** (`My Space`, `Team`, `Organization`) with a universal `+` Quick Add button and **Zia AI HR Assistant**.
  - Zoho Payroll compresses the entire monthly payroll engine into **9 top-level sidebar items**, a **6-step Getting Started checklist**, and a **4-step linear Pay Run Wizard** (`Process` → `Review/Inline Adjust + Error Flags` → `Submit & Approve` → `Record Payment + Bank Advice + Auto-Publish`).
- **MasterHRMS** actually possesses **deeper single-database unification** (avoiding Zoho's notorious 3-app Recruit↔People↔Payroll one-way sync limitations) and strong India enterprise modules (36-state statutory registry, MoM variance bridge, DigiLocker/PAN/IMPS pre-boarding KYC, CLRA/POSH, EWA, WhatsApp Bot), **but buries that power under severe route sprawl, duplicate pages, competing backend engines, and fragmented settings**:
  - **221** HR routes (`/hr/*`), **102** Employee Self-Service routes (`/me/*`), and **33** Tenant Admin routes (`/tenant/*`) — including **40 Payroll pages** (backed by **3 competing Payroll APIs/dashboards**), **34 Recruitment/Onboarding pages**, **17 Attendance pages**, **15 Organization pages**, and **6 overlapping Settings screens** (including a **3,073-line** `/hr/settings/page.tsx` and a **2,582-line** `TenantSystemSettingsConsole`).

### Pillar-by-Pillar Comparative Scorecard

| Benchmark Pillar | Zoho People + Zoho Payroll (2025–2026) | MasterHRMS (Verified Codebase) | Winner | Primary Root Cause of Gap |
| --- | --- | --- | --- | --- |
| **1. Onboarding & Core Directory** | 2-tier conditional Flow Builder (Candidate Pre-onboarding Portal + Day-1 Employee Onboarding), auto-DoJ triggers, LMS course binding, unified Directory + Employee Tree | 5 fragmented onboarding routes (1 exact duplicate re-export), addon-gated Pre-boarding KYC, 2,142-line 5-step manual `/hr/employees/new` wizard, no conditional flow builder or LMS binding | **Zoho People** *(UX/Flow)* / **MasterHRMS** *(India e-KYC/BGV)* | Route fragmentation + lack of automated rule-based onboarding flows |
| **2. Attendance, Shifts & Leave** | Unified Attendance/Shift/Leave tabs, geofencing + facial + IP/QR check-in, clean Operations vs. Policy split, payroll processing cutoff alignment | 17 Attendance routes + 6 Leave routes (duplicate `/hr/attendance` re-export, duplicate `timesheet` vs `timesheets`), scattered policy/master subpages | **Zoho People** | MasterHRMS has feature parity on punch modes, but 3–4× too many navigation hops |
| **3. Payroll Execution & Compliance** | 9 sidebar items, 6-step Setup Checklist, 4-step Pay Run Wizard, inline LOP/bonus + validation flags, Old vs. New Tax Regime Comparator + POI upload, Form 16 Signer | 40 Payroll routes (34 HR sidebar links), 3 competing Payroll hubs (`/hr/payroll`, `/dashboard`, `/command-hub`), 3 different APIs, 16-stage state machine (hardcoded `10/2026`), missing ESS Tax Calculator & POI upload UI | **Zoho Payroll** *(decisively on UX)* | Extreme Payroll page sprawl + dual/triple engine overlap + missing ESS tax UX |
| **4. Recruitment, Performance, LMS, Assets & Exit** | Full SCORM 1.2/2004 + Quiz/Question Bank + Blended LMS + Learning Plans; KRA/OKR + 360°; automated Exit pipeline + Alumni Portal; Recruit→People handoff | Native single-DB ATS + 9-box/OKRs + F&F preview on Exit, **but** Training/LMS (11 routes) is metadata-only (`materialsUrl` link; no SCORM/quizzes/auto-certs), Exit split across 6 routes with no Alumni Portal | **Zoho People** *(LMS & Exit)* / **MasterHRMS** *(Native ATS+HR+Assets DB)* | MasterHRMS LMS lacks e-learning runtime; Exit lacks post-deactivation Alumni continuity |
| **5. ESS UX & Unified Settings IA** | 3-Space ESS (`My Space / Team / Organization`), customizable widgets, `+` Quick Add, Zia AI, `Manage Services` granular toggles, Operations vs. Settings, Global Settings Search | 102 `/me/*` routes (duplicate awards/profile/meetings + admin-leaking asset depreciation/types in ESS); 6 overlapping Settings hubs; coarse ERP-only module toggles | **Zoho People** *(decisively)* | No Operations vs. Settings boundary; 1-page-per-master pattern; no HR service toggles |

---

## 2. Verified Baseline: MasterHRMS Actual Route & Codebase Footprint

Every comparison below is anchored in exact counts verified from `CMS/src/app/(workspace)/` and the three navigation manifests:

| Domain | Verified `page.tsx` Count | Sidebar Link Count | Verified Structural Sprawl / Duplication Evidence |
| --- | ---: | ---: | --- |
| **HR Payroll (`/hr/payroll/*`)** | **40** | 34 (`hr-sidebar.ts`) / 35 (`tenant-sidebar.ts`) | 3 competing entry hubs: `/hr/payroll` (`424` LOC, calls `/api/payroll/runs`), `/hr/payroll/dashboard` (`PayrollDashboardView`), `/hr/payroll/command-hub` (`789` LOC, calls `/api/payroll/cycles`, 16 stages, hardcoded default `selectedMonth=10, selectedYear=2026`), PLUS `/hr/payroll/runs` (`1,306` LOC, calls `/api/v1/hr/payroll/runs` + `paydeskApi`). 3 settings screens: `/hr/payroll/setup` (`299` LOC), `/hr/payroll/settings` (`1,204` LOC), `/hr/settings` (`salary-settings` tab). |
| **HR Recruitment & Onboarding (`/hr/recruitment/*`)** | **34** | 23 | 5 onboarding routes: `/hr/recruitment/onboarding` literally re-exports `../candidate-onboarding/page` (`7` LOC); plus `preboarding` (`877` LOC, addon `preboarding-bgv`), `onboarding-checklists`, `check-items`. 7 single-master CRUD pages (`job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`, `offer-templates`). |
| **HR Attendance (`/hr/attendance/*`)** | **17** | 16 | `/hr/attendance/page.tsx` (`5` LOC) is a direct re-export of `./records/page`. Both `/hr/attendance/timesheet` AND `/hr/attendance/timesheets` exist on disk. |
| **HR Organization (`/hr/organization/*`)** | **15** | 13 | 1 dedicated page per master lookup: `branches`, `departments`, `designations`, `holidays`, `announcements`, `suggestions`, `document-types`, `award-types`, `certificate-templates`, `certificate-branding`, `career-page-seo`, `manager-changes`. |
| **HR Documents (`/hr/documents/*`)** | **15** | 8 | Split across `vault`, `categories`, `compliance`, `contracts`, `contract-templates` (+3 CRUD subroutes), `contract-types`, `letters`, `templates` (+3 CRUD subroutes), `acknowledgements`. |
| **HR Lifecycle & Exit (`/hr/lifecycle/*`)** | **14** | 13 | Exit split across `resignations`, `notice-period`, `terminations`, `exits` (`301` LOC), `exit-intelligence` (addon), plus `/hr/payroll/final-pay`. |
| **HR Performance (`/hr/performance/*`)** | **13** | 11 | Split across `hub`, `goals`, `indicators`, `indicator-categories`, `cycles`, `reviews`, `reviews/schedule`, `appraisals`, `feedback`, `pip`, plus `/hr/talent/succession-skills` & `/okr`. |
| **HR Training & LMS (`/hr/training/*`)** | **11** | 7 | Duplicate routes `/hr/training/trainings` vs `/hr/training/employee-trainings`, plus separate `overview` vs `employee-trainings/dashboard`, `programs` (`798` LOC), `types`, `sessions`, `certifications`. |
| **HR Leave (`/hr/leave/*`)** | **6** | 6 | `hub`, `applications`, `balances`, `types`, `policies`, `encashment-compoff`. |
| **HR Assets (`/hr/assets/*`)** | **5** | 4 (+`/disposal` in Tenant) | `register`, `types`, `depreciation`, `requests-maintenance`, plus `/disposal`. |
| **HR Settings (`/hr/settings/*`)** | **3** | 5 | `/hr/settings/page.tsx` is a **3,073-line monolith** with 15 tabs (`organization`, `company-profile`, `workspace-branding`, `workspace`, `system-settings`, `leave-types`, `departments`, `approvals`, `salary-settings`, `invoice-settings`, `custom-fields`, `config-hub`, `ai-settings`, `security`, `email`) duplicating Tenant Settings, Payroll Setup, Leave Types, Departments, and Workflows! |
| **Employee Self-Service (`/me/*`)** | **102** | ~82 | Duplicate/overlapping entries: `/me/awards` vs `/me/lifecycle/awards`; `/me/profile` vs `/me/account`; `/me/meetings` vs `/meeting-hub` vs `/me/zoom-meetings`; `/me/attendance/records` vs `/me/attendance/requests` vs `/me/attendance/regularizations`. Admin-leaking ESS links: `/me/assets/depreciations` ("Asset Valuation") and `/me/assets/types` ("Equipment Catalog"). |
| **Tenant Admin (`/tenant/*`)** | **33** | 180+ (with embedded HR + ERP) | `/tenant/settings` (Overview Hub + **2,582-line** `TenantSystemSettingsConsole`), `/tenant/hrm-setup` (renders the exact same `TenantSystemSettingsConsole` with `mode="hrm-setup"`), `/tenant/modules` (6 coarse suites only), `/tenant/mail-templates`, `/tenant/mail-settings`, `/tenant/domain`, `/tenant/onboarding`. |

---

## 3. Pillar 1: Employee Onboarding & Core Directory

### How Zoho People Does It (2025–2026)
1. **Two Distinct, Connected Onboarding Tiers (`Settings > Onboarding > Flows`):**
   - **Candidate Onboarding (Pre-Onboarding):** Operates on an isolated, tokenized **Candidate Portal** (`people.zoho.com/<portal>/cp/preonboarding`) with configurable link expiration (up to 120 days). Candidates view a branded Welcome Video/page, fill personal/education/bank forms, review & e-sign Offer/Appointment/NDA letters (via Mail Merge + Zoho Sign), and acknowledge policies *before Day 1*.
   - **Employee Onboarding (Day 1+):** Triggered automatically on Date of Joining (DoJ) or via 1-click **"Trigger Onboarding"** from `Operations > Employee Information`. Auto-posts a **Welcome Aboard Feed** to the Team/Organization wall, assigns multi-page compliance forms, **binds mandatory LMS courses** (Code of Conduct, POSH, InfoSec) directly into the onboarding steps, and tracks backend **Admin Checklists** (IT laptop, badge, email provisioning).
2. **Conditional Flow Builder:** HR builds multiple onboarding paths segmented by **Location, Department, Role, or Designation** (e.g., Remote Engineering vs. Factory Shift Worker) without cloning static checklists.
3. **1-Click Candidate→Employee Conversion:** Once pre-onboarding is verified, HR converts Candidate → Employee (or Contractor); pre-onboarding access automatically expires and ESS access activates with zero re-entry.
4. **Core Directory + Employee Tree:** Unified directory under `Organization` space with fast faceted filtering (department, location, designation), interactive **Employee & Department Tree**, strict field-level RBAC, and **Zia AI** lookup ("Who is Priya's reporting manager?").

### Side-by-Side Comparison vs MasterHRMS

| Capability | Zoho People | MasterHRMS (Actual Implementation) | Gap / Click Impact |
| --- | --- | --- | --- |
| **Onboarding Routes / Navigation** | 1 service (`Onboarding`) split cleanly into Candidate Onboarding + Employee Onboarding + Settings Flow Builder | **5 routes** under Recruitment (`onboarding`, `candidate-onboarding`, `preboarding`, `onboarding-checklists`, `check-items`) + `/hr/employees/new` (2,142 LOC) | `/hr/recruitment/onboarding` is a dead duplicate re-export of `candidate-onboarding`. HR jumps across 4–5 pages to build check items → checklist → assign onboarding → run preboarding KYC → create employee. |
| **Conditional Flows by Role/Branch** | Native rule-based Flow Builder (`Location / Dept / Role / Designation`) | Flat template dropdown (`templateId` in `candidate-onboarding/page.tsx`) | **Missing.** Cannot auto-route branch-specific or role-specific welcome packs, documents, or checklists. |
| **Auto-Trigger on Date of Joining** | Toggleable automatic initiation on DoJ + action/date workflows | Manual modal creation (`Save` in `candidate-onboarding`) | **Missing.** HR must remember to manually start onboarding for each hire. |
| **Onboarding ↔ LMS Course Binding** | Mandatory LMS courses embedded natively inside the onboarding steps | Completely disconnected (`/hr/training/employee-trainings` requires manual enrollment) | **Missing.** New hires must be separately enrolled into mandatory induction/compliance training. |
| **Welcome Feed & Orientation Video** | Built-in Welcome Page video + auto-posted Welcome Aboard card on Org/Team wall | Not wired into onboarding (announcements live separately at `/hr/organization/announcements`) | **Missing** high-engagement Day-1 experience. |
| **India Pre-boarding e-KYC & BGV** | Requires 3rd-party marketplace integrations | **Built-in** at `/hr/recruitment/preboarding` (Aadhaar DigiLocker, PAN ITD, IMPS Penny-Drop, EPFO UAN, 4 BGV checks) | **MasterHRMS Advantage** — but currently siloed behind `preboarding-bgv` addon and disconnected from `candidate-onboarding`! |
| **Manual Employee Creation Friction** | Quick Add modal (core fields) + employee self-fills remaining profile via Onboarding Flow | **2,142-line 5-step wizard** (`/hr/employees/new`: Personal → Employment → Contact → Banking → Documents) requiring HR to type everything up front | **High HR click burden.** HR should only enter 6–8 core fields + Invite, letting the employee self-complete Contact/Banking/Documents. |

### Recommended MasterHRMS Upgrades (Pillar 1)
1. **Unify the 5 onboarding routes into 1 `Onboarding Studio` (`/hr/onboarding`)** with 4 tabs: `Active Joiners` (combining Pre-boarding KYC + Candidate/Employee Onboarding pipeline), `Flow Builder` (rules by Branch/Dept/Employment Type), `Checklists & Items` (inline drawer, killing separate `check-items` & `onboarding-checklists` pages), and `Settings`. Remove the duplicate `/hr/recruitment/onboarding` route via redirect.
2. **Add "Quick Invite & Self-Onboard" mode to `/hr/employees/new`:** Allow HR to create a hire with just Name, Email, Branch, Department, Designation, DoJ, CTC/Template, and Onboarding Flow (~6 clicks) → auto-send Candidate Portal link for self-service Bank/KYC/Document capture.
3. **Wire Pre-boarding KYC → Day-1 Auto-Conversion → Mandatory LMS Enrollment + Auto-Welcome Announcement.**

---

## 4. Pillar 2: Attendance, Shifts & Leave Management

### How Zoho People Does It (2025–2026)
1. **Clean Operations vs. Settings Split:**
   - **Operations (Daily HR/Manager Work):** `Attendance` (List/Tabular/Calendar views, Live Status, Regularization queue), `Shift` (Visual roster schedule + rotation), `Leave Tracker` (Requests, Balances, Team Calendar, Holidays).
   - **Settings (Admin-Only Configuration):** All rules—Check-in modes (Web, Mobile, Biometric, QR, Facial Recognition), IP restrictions, Geofencing radius (meters per job site with spoof detection), Grace periods, Shift allowances, Leave Types, Accrual/Carry-forward/Encashment policies—sit cleanly behind the `Settings` gear rather than cluttering daily sidebar menus.
2. **Tight Payroll Cut-off Integration:** Zoho People defines explicit **Pay Period & Processing Day cutoffs** so managers receive reminders to clear pending regularizations and leave approvals *before* LOP calculation locks for payroll.
3. **2-Click Employee Actions:** From `My Space` or the `+` Quick Add button, an employee punches in/out, applies leave (with live balance + holiday preview), or raises a missed-punch regularization directly on the anomalous attendance row—no hunting across 10 separate sub-pages.

### Side-by-Side Comparison vs MasterHRMS

| Capability | Zoho People | MasterHRMS (Actual Implementation) | Gap / Click Impact |
| --- | --- | --- | --- |
| **HR Sidebar Route Count (Attendance + Leave)** | **3 core services** (Attendance, Shifts, Leave) with tabbed views + Settings drawer | **23 `page.tsx` routes** (17 Attendance + 6 Leave) exposed as **22 separate HR sidebar links** | **Extreme navigation fatigue.** Daily queues (`live`, `records`, `regularizations`, `overtime`, `wfh`, `shift-swaps`) are mixed right alongside rare admin setups (`verification`, `policies`, `devices`, `types`). |
| **Duplicate / Confusing Routes** | Zero duplicates | `/hr/attendance` re-exports `/hr/attendance/records`; both `/hr/attendance/timesheet` and `/hr/attendance/timesheets` exist; ESS splits `/me/attendance/records`, `/me/attendance/requests`, `/me/attendance/regularizations`, `/me/attendance/wfh`, `/me/attendance/shift-swaps` into 5 separate sidebar pages | Employees and HR constantly misclick between overlapping attendance views. |
| **Inline Regularization from Attendance Row** | Click missed punch directly on calendar/log → inline Regularize modal | Employee must leave `/me/attendance/records`, expand sidebar, open `/me/attendance/regularizations` or `/me/attendance/requests` | **3–4 unnecessary clicks per exception.** |
| **Visual Shift Roster & Rotation Planner** | Interactive drag/assign weekly/monthly roster calendar with auto-rotation & allowance tags | Separate CRUD pages for `/hr/attendance/shifts`, `/hr/attendance/shift-swaps`, and `/hr/payroll/components/shift-rules` | Shift allowance rules live inside Payroll while Shifts live in Attendance—forcing cross-module jumping. |
| **Attendance-to-Payroll Cutoff Lock & Pre-Lock Nudge** | Built-in Pay Period & Processing Day cutoff with pending-approval alerts before LOP lock | Attendance Lock lives deep inside `/hr/payroll/command-hub` (Stage 3–4), detached from Attendance/Leave hubs | HR doesn't see "14 unapproved regularizations / 5 pending leaves blocking Oct payroll lock" inside Attendance/Leave Hubs. |
| **Multi-Modal Punch & Field Ops** | Web, Mobile, Biometric, QR, Face, Geofence, IP | Web, Smart Selfie/Field, Kiosk Mode, Verification Masters (Geo/IP/QR/Site), Biometric Devices, Field Monitoring/SOS | **Feature Parity (MasterHRMS even adds Shop-Floor Kiosk & Field SOS)** — problem is purely UX/IA packaging, not missing backend capabilities! |

### Recommended MasterHRMS Upgrades (Pillar 2)
1. **Collapse 17 HR Attendance routes → 3 Tabbed Hubs** (+ move rare configs into Unified Settings):
   - `/hr/attendance` (**Operations Hub**): Tabs = `Live Today` | `Monthly Matrix` | `Daily Logs & Reports` | `Timesheets`
   - `/hr/attendance/requests` (**Unified Exceptions Queue**): Tabs = `Regularizations` | `Overtime` | `WFH` | `Shift Swaps` (with 1-click bulk approve & payroll-cutoff blocker badge!)
   - `/hr/attendance/shifts` (**Rosters & Shifts**): Visual Roster Grid + Shift Master + Shift Allowance Rules (pulled out of Payroll's 40-page maze)
   - Move `Policies`, `Verification Masters (Geo/IP/QR)`, `Biometric Devices`, and `Kiosk Setup` into **Settings → Attendance & Time**.
2. **Collapse 6 HR Leave routes → 2 Clean Views:**
   - `/hr/leave` (**Leave Hub**): Tabs = `Applications Queue` | `Team Calendar` | `Employee Balances` | `Encashment & Comp-Off`
   - Move `Leave Types`, `Leave Policies`, and `Holiday Calendar` into **Settings → Leave & Holidays**.
3. **Add Inline "Regularize / Apply WFH / Apply Leave" row actions** directly on `/me/attendance/records` and collapse 10 ESS Attendance pages into **1 tabbed `/me/attendance` workspace**.

---

## 5. Pillar 3: Payroll Execution, Compliance & Employee Payslip UX

> **CRITICAL FINDING:** This is MasterHRMS's highest-ROI simplification opportunity. Zoho Payroll proves that full Indian statutory compliance (EPF, ESIC, PT, LWF, TDS, Form 16, ECR, Loans, Off-Cycle, F&F, GL Sync) needs **9 sidebar items and 4 wizard steps**—NOT **40 pages, 3 competing dashboards, and a 16-stage state machine**.

### How Zoho Payroll Does It (2025–2026)
1. **Ultra-Clean 9-Item Sidebar:**
   `Dashboard` · `Employees` · `Pay Runs` · `Approvals` · `Form 16 / Taxes` · `Loans` · `Documents` · `Reports` · `Settings`
2. **Guided 6-Step "Getting Started" Setup Checklist (First-Time Admin UX):**
   1) Organization Profile → 2) Tax & Statutory Info (PAN/TAN/EPF/ESI/PT/LWF) → 3) Pay Schedule & Work Week → 4) Salary Components → 5) Add/Sync Employees → 6) Prior Payroll YTD (skippable). Progress bar tracks readiness until first pay run unlocks.
3. **4-Step Linear Monthly Pay Run Wizard (`Pay Runs`):**
   - **Step 1 — Process Pay Run:** Active period card sits at top of `Pay Runs`; 1 click creates **Draft** with synced LOP, earnings, EPF (capped ₹15k vs actual toggle), ESI (auto-drop >₹21k), state PT, LWF, and Section 192 monthly TDS.
   - **Step 2 — Inline Review & Exception Resolution:** Single table with inline slide-over per employee to edit LOP days, add one-time bonuses/deductions, or `...` → **Skip / Withhold Salary**. Automatic **Warning Flags** highlight missing PAN (20% TDS risk), invalid IFSC, or missing PT work location—fixable directly from the exception drawer without abandoning the wizard!
   - **Step 3 — Submit & Approve:** Simple 1-click **Submit and Approve** (or multi-level **Submit for Approval** → Approver clicks **Approve**).
   - **Step 4 — Record Payment & Auto-Publish:** Download Bank Advice / WPS file (or trigger direct bank payout) → click **Record Payment** (Date + Paid From Account) → Status flips to **Paid**, locking & auto-publishing password-protected payslips + TDS worksheets to ESS, and unlocking **1-click EPF ECR, ESI Return, and Form 24Q exports**.
4. **Off-Cycle & F&F Live Inside the Same `Pay Runs` Screen:** `Create Pay Run` → Regular / Off-Cycle / Final Settlement (auto-drafted when employee LWD is saved in Exit!).
5. **Best-in-Class Employee Payroll UX (ESS):**
   - Clean card dashboard for **Payslips** (password-protected PDF), **Annual Earnings/TDS Summary**, **IT Declaration Wizard ("Submit & Compare" Old vs. New Tax Regime Calculator)**, **Proof of Investments (POI) receipt upload with live Approved/Rejected/Resubmit tracker**, and **Digitally Signed Form 16** (batch-signed via Zoho Form 16 Signer Tool + 1-click publish).

### Side-by-Side Comparison vs MasterHRMS

| Dimension | Zoho Payroll | MasterHRMS (Verified Codebase) | Severity & Impact |
| --- | --- | --- | --- |
| **Payroll Page / Menu Count** | **9 sidebar items** (all settings consolidated under 1 `Settings` hub) | **40 `page.tsx` routes** (**34 links** in `hr-sidebar.ts`, **35** in `tenant-sidebar.ts` adding `/provident-fund`) | **P0 UX Bloat:** 4.4× more navigation items than Zoho Payroll; admins do not know which screen is the canonical workflow. |
| **Competing Payroll Entry Points & APIs** | 1 `Pay Runs` engine, 1 API model | **3 competing Payroll home/execution pages hitting 3 different backend endpoints:**<br>1. `/hr/payroll` (`Payroll Hub`) → `/api/payroll/runs`<br>2. `/hr/payroll/command-hub` (`16-Stage Command Hub`) → `/api/payroll/cycles` *(with hardcoded `selectedMonth = 10`, `selectedYear = 2026`!)*<br>3. `/hr/payroll/runs` + `/hr/payroll/runs/[id]` → `/api/v1/hr/payroll/runs` + `paydeskApi`<br>4. Plus `/hr/payroll/dashboard` (`PayrollDashboardView`) | **P0 Architectural Defect:** Split-brain payroll UX! Users clicking "Payroll Home", "Payroll Hub", "Payroll Command Hub", and "Payroll Runs" enter completely different pipelines with inconsistent statuses and API contracts. |
| **Monthly Pay Run Steps & Page Hops** | **4 steps inside 1 screen** (~5–7 clicks total) | **12–16 stages / 7+ page hops** across `variable-inputs` → `command-hub` or `runs` → `runs/[id]` → `approvals` → `disbursements` → `payslips` → `accounting-sync` → `forms`/`statutory-registers` | **3×–4× click overhead** and high risk of half-finished payroll cycles. |
| **Payroll Setup & Settings Sprawl** | 1 guided `Getting Started` checklist + 1 `Settings` screen (`Org Profile`, `Taxes`, `Statutory`, `Salary Components`, `Pay Schedule`, `Preferences`) | Split across **7+ separate pages**: `/hr/payroll/setup` (`299` LOC), `/hr/payroll/settings` (`1,204` LOC), `/hr/settings` (`salary-settings` tab), `/hr/payroll/components`, `/hr/payroll/structures`, `/hr/payroll/components/shift-rules`, `/hr/payroll/bank-accounts`, `/hr/payroll/payslips/template`, `/hr/payroll/calendar`, `/hr/payroll/autopilot` | Admins must bounce across 7+ URLs before their first pay run can succeed, with **no guided Setup Readiness Checklist**. |
| **Pre-Run Error Validation & Inline Fix** | Automatic warning flags (Missing PAN, invalid IFSC, missing PT state, ESI threshold) with inline fix | `/hr/payroll/runs/[id]` (`2,111` LOC) DOES have a strong pre-payroll checklist, MoM bridge (`paydeskApi.getRunBridge`), Variance Inspector Drawer, Hold toggle, and 2FA OTP release! **But** it is buried behind `/hr/payroll/runs` while the primary CTA on `/hr/payroll` pushes users to the older `/hr/payroll/command-hub`! | MasterHRMS's **best** payroll screen (`runs/[id]`) is shadowed by an older competing screen (`command-hub`). |
| **ESS Tax Regime Comparator & POI Upload** | Interactive **Old vs. New Tax Regime Calculator ("Submit & Compare")** + direct **POI Bill/Receipt Upload** + per-proof Approved/Rejected status | Verified in `CMS/src/app/(workspace)/me/payroll/tax/page.tsx` (295 LOC): Simple `<select>` for `new`/`old` + numeric inputs for 80C/80D/Sec 24/HRA. **NO Old vs. New tax liability comparison calculator**, and the "Attached Proof Documents" card (lines 265–293) is **read-only with NO file upload button/widget**! | **P1 Functional & UX Gap:** Employees cannot compare tax regimes before choosing, and cannot upload rent/80C proof receipts directly on the Tax Declarations page. |
| **Form 16 Digital Signature & Publishing** | Dedicated Form 16 workflow + batch Digital Signature tool + 1-click ESS publish | `/hr/payroll/forms` + `/me/payroll/statutory-forms` exist, but lack a guided Part A/B upload + DSC signing + 1-click publish workflow | **P2 Gap** for India FY-end compliance readiness. |
| **ESS Payslip UX & Explainability** | Clean card list, breakdown, password-protected PDF | Verified in `me/payroll/payslips/page.tsx` (1,098 LOC): Rich month highlights (Bonus / Revision +%), PDF/Excel export, AND **AI Payslip Explainability quick prompts** ("Why did my income tax change this month?") | **MasterHRMS Advantage** (on AI explainability), once paired with password-protected PDF option & tax calculator. |

### Recommended MasterHRMS Payroll Simplification Blueprint (40 Pages → 6 Clean Hubs)
Adopt Zoho Payroll's minimalist shell while keeping MasterHRMS's superior Paydesk MoM Variance Bridge, 2FA release, and 36-state statutory registry:
1. **Unify onto ONE Payroll Engine & API (`/api/v1/hr/payroll/*`):** Deprecate the split-brain `/hr/payroll/command-hub` (16-stage `/api/payroll/cycles`) and merge its lock/GL/statutory capabilities into the modern Paydesk `runs/[id]` 4-step wizard.
2. **Collapse 34 HR Payroll sidebar links into 6 canonical hubs:**
   - **1. Payroll Home & Setup Checklist (`/hr/payroll`):** First-time 6-step Setup Readiness Banner + Next Pay Run Hero Card + YTD Payroll KPIs (absorbs `dashboard`, `command-hub`, `calendar`, `autopilot`, `simulator`).
   - **2. Pay Runs (`/hr/payroll/runs`):** Regular, Off-Cycle, F&F, and Contractor pay runs in ONE screen with a **4-step Guided Run Wizard**:
     - *Step 1: Inputs & Exceptions* (Synced Attendance/LOP + Variable Inputs + Inline Missing PAN/IFSC/PT warning fixes)
     - *Step 2: Review & Variance* (Paydesk MoM Bridge + Inline Hold/Skip/Override Drawer)
     - *Step 3: Approve* (1-Click or Dual HR/Finance Approval + 2FA OTP)
     - *Step 4: Disburse & Publish* (Bank Advice/Bulk Routing + Record Payment + Auto-Publish Payslips + Auto-Post GL)
     *(Absorbs `variable-inputs`, `off-cycle`, `approvals`, `disbursements`, `contractors`, `final-pay`, `payslips`, `payslips/insights`, `accounting-sync`, `cost-allocation`)*
   - **3. People & Compensation (`/hr/payroll/compensation`):** Tabs = `Employee Salaries` | `Increments & Revisions` | `Reimbursements & Loans` | `EWA` *(absorbs `employee-salaries`, `reimbursements-loans`, `ewa`)*
   - **4. Taxes & Statutory (`/hr/payroll/compliance`):** Tabs = `TDS & Declarations` | `Year-End True-Up` | `EPF / ESIC / PT / LWF Filings (ECR & Returns)` | `Form 16` | `Statutory Registers` *(absorbs `tax`, `tax/year-end`, `statutory-programs`, `forms`, `statutory-registers`, `/provident-fund`)*
   - **5. Payroll Settings (`/hr/payroll/settings`):** Tabs = `Pay Schedule & Autopilot` | `Salary Components & Structures` | `Statutory Rules (36 States)` | `Bank Accounts` | `Payslip Template` | `Contract Billing` *(absorbs `setup`, `structures`, `components`, `shift-rules`, `bank-accounts`, `payslips/template`, `billing`, and removes duplicate `salary-settings` from `/hr/settings`)*
3. **Upgrade `/me/payroll/tax`:** Add live **Old vs. New Tax Regime Side-by-Side Estimator** + inline **POI Proof Upload** per section (80C, 80D, HRA, Sec 24) with approval status chips.

---

## 6. Pillar 4: Recruitment, Performance, Training/LMS, Assets & Offboarding/Exit

### A. Training & LMS (Biggest Functional Gap vs Zoho People)
- **Zoho People LMS (2025–2026):** Full native LMS featuring **SCORM 1.2 & 2004 ZIP import & completion tracking**, multi-module **Course Builder** (videos, PDFs, links, text lessons, assignments), **Online Tests & Randomized Question Banks with auto-grading**, **Blended Learning** (virtual Zoho Meeting webinars + physical classrooms + batch rosters + attendance), **Targeted Learning Plans** (multi-course tracks auto-assigned by role/dept/skill or during Onboarding), **Auto-issued Certificates**, and full **Mobile LMS** playback.
- **MasterHRMS Training (`/hr/training/*`, 11 pages):** Verified in `hr/training/programs/page.tsx` (`798` LOC) and `hr/training/programs/[id]/page.tsx` (`323` LOC):
  - `TrainingProgramItem` is a **flat metadata tracker** (`name`, `trainingTypeId`, `description`, `durationHours`, `cost`, `capacity`, `prerequisites`, single `materialsUrl`/`materialsName`, `isMandatory`, `allowSelfEnrollment`).
  - **Missing vs Zoho:** No SCORM 1.2/2004 runtime, no multi-chapter course player, no built-in quiz/question bank/auto-grading engine, no multi-course Learning Plans, no auto-enrollment triggers from Onboarding or Role changes, and no automated certificate generation on quiz pass.
  - **Navigation Bloat:** Exposes 7 sidebar links + 11 pages including duplicate `/hr/training/trainings` vs `/hr/training/employee-trainings` and split `Training Overview` vs `Training Dashboard`.

### B. Recruitment (ATS) → Onboarding Handoff
- **Zoho Recruit + Zoho People:** Requires configuring marketplace integration and field mapping between two separate products (`Setup > Marketplace > Zoho People`), triggering Candidate→Employee/Contractor push when status hits *"Hired"*.
- **MasterHRMS Advantage:** ATS lives in the **same database** as Core HR and Payroll!
- **MasterHRMS Friction:** **34 `page.tsx` routes** and **23 sidebar links** under `Recruitment (ATS)`, including 7 separate master-table pages (`job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`, `offer-templates`) and 5 onboarding pages. Collapsing ATS masters into a single `Recruitment Settings` tab cuts 10+ sidebar items immediately.

### C. Performance Management (KRAs, OKRs, 360° & Continuous Feedback)
- **Zoho People:** Unified Performance service combining **KRAs** (role responsibilities), **OKRs** (aligned company/team/individual goals), **360° Multi-rater & Self/Manager Appraisals**, **Continuous Feedback**, and Skill Sets inside 1 tabbed service.
- **MasterHRMS:** Feature-rich (`OKRs & Goals`, `9-Box Appraisals`, `Continuous Feedback`, `PIP`, `Succession & Skills Matrix`), **but fragmented across 13 HR pages + 6 ESS pages + a separate `/okr` Tenant route** (`wm_okr` in `tenant-sidebar.ts` vs `/hr/performance/goals` in `hr-sidebar.ts`!). Separate pages for `Review Indicators`, `Indicator Categories`, `Review Cycles`, `Schedule Reviews`, and `Employee Reviews` force 5 page hops just to launch a review cycle.

### D. Assets Management
- **Zoho People:** Lightweight asset allocation tracking tied directly to **Onboarding allocation checklists** and **Offboarding return clearance checkpoints** (often supplemented by ManageEngine/Zoho Creator for deep ITAM).
- **MasterHRMS Advantage:** Dedicated **Asset Register, Depreciation, Maintenance/Requests, and Asset Disposal** (`/hr/assets/*` + `/disposal`) are stronger out-of-the-box than Zoho People's core asset form.
- **MasterHRMS Gap:**
  1. Asset assignment is not auto-triggered by Onboarding Flows, and asset return is not hard-linked as an auto-verified blocker inside `/hr/lifecycle/exits` (the exit checklist uses manual boolean checkboxes rather than querying live unreturned assets assigned to the employee).
  2. **ESS Leak:** `employee-sidebar.ts` exposes `/me/assets/depreciations` ("Asset Valuation") and `/me/assets/types` ("Equipment Catalog") to regular employees!

### E. Offboarding / Exit Checklist & Alumni Continuity
- **Zoho People + Zoho Payroll:** Resignation/termination triggers a customizable **Exit Workflow Pipeline** → multi-department **Clearances** (IT, Finance, Admin, Manager) → automated **Exit Interview** → auto-generated **Relieving & Experience Letters** → automatic **Final Settlement (F&F) Payroll Draft** in Zoho Payroll → optional **Alumni Portal** so departed staff can still download Form 16, final payslips, and relieving letters after their corporate login is deactivated.
- **MasterHRMS:** Verified in `hr/lifecycle/exits/page.tsx` (`301` LOC):
  - **Strength:** Actually includes an **F&F Preview** query (`/hr/lifecycle/exits/${id}/fnf-preview`) and department checklist checkboxes inside the Exit modal!
  - **Gaps:**
    1. Lifecycle/Exit is split across **6 separate HR pages**: `resignations`, `notice-period`, `terminations`, `exits`, `exit-intelligence` (addon), and `/hr/payroll/final-pay`.
    2. Clicking **Finalize** (`PUT /hr/lifecycle/exits/${id}/finalize`) deactivates the employee's user account (`"Employee exit finalized. User access deactivated"`), but there is **no read-only Alumni Portal**—meaning ex-employees have to email HR manually next June to get their Form 16 and final F&F payslip!
    3. Finalizing an exit does not automatically generate a ready-to-approve F&F Pay Run draft in Payroll.

---

## 7. Pillar 5: Employee Self-Service (ESS) UX & Settings / Admin Information Architecture

> **THIS IS ZOHO PEOPLE'S BIGGEST ARCHITECTURAL LESSON FOR MASTERHRMS.**

### How Zoho People Prevents Page Sprawl
1. **The 3-Space ESS Model (Web & Mobile):**
   - **`My Space`** (Personal): Customizable drag-and-drop dashboard widgets (`Activities/Actions`, `Web Check-In/Out`, `Leave Summary`, `Attendance/Timesheets`, `Goals`, `Feeds`, `Profile`).
   - **`Team`** (Peer & Manager): `Team Overview` (who is in/out today), `Department Wall`, `Celebrations/Milestones`, `Reportees` cards, `Pending Team Approvals`, `Team Surveys & Learning`.
   - **`Organization`** (Company): `Announcements`, `Employee & Department Tree`, `Directory`, `Policy Documents`, `Holidays`, `Quick Links`.
   - **Universal `+` Quick Add Button** (bottom bar on mobile / top bar on web): 1-click Apply Leave, Regularize Attendance, Log Time, Raise HR Case.
   - **Zia AI Assistant:** Natural-language chat/voice across Web, Mobile, Slack, and MS Teams for leave filing, policy Q&A, directory lookup, and approval reminders.
2. **Strict `Operations` vs. `Settings` Separation:**
   - Daily HR operators live in **Operations** (clean data views, requests, rosters, reports).
   - Configuration lives exclusively behind the top-right **Settings Gear**, organized into **6 predictable categories** (`General`, `Organization`, `User Access Control`, `Customization`, `Automation`, `Manage Services`) with a **Global Settings Search Bar** (type `"leave carry forward"` or `"PF ceiling"` → jump straight to the toggle!).
3. **`Manage Services` Modular Control:**
   - Admins toggle individual HR services on/off (`Leave`, `Attendance`, `Shifts`, `Timesheet`, `Onboarding`, `Performance`, `LMS`, `Compensation`, `Cases`, `Exit`, `Files`), **rename labels** (e.g., rename "Leave" → "PTO"), and **reorder sidebar placement**—keeping small companies clean and letting large enterprises activate advanced modules gradually.

### MasterHRMS Reality Check (Verified Sprawl)
1. **ESS Overwhelm (`employee-sidebar.ts` — 102 `page.tsx` routes, ~82 sidebar links):**
   - 6 sections expanding into 13 nested accordions with **obvious duplicates & leaks**:
     - **Duplicate Awards:** `/me/awards` ("My Awards") AND `/me/lifecycle/awards` ("Lifecycle Awards").
     - **Duplicate Profile:** `/me/profile` ("My Profile Card") AND `/me/account` ("My Profile & Account") AND `/me/profile/change-requests` ("My Profile Requests").
     - **Triple Meetings:** `/me/meetings` ("My Meetings") AND `/meeting-hub` ("Meeting Hub") AND `/me/zoom-meetings` ("My Video Meetings").
     - **10 Attendance Pages:** `smart`, `records`, `requests`, `daily-report`, `timesheet`, `regularizations`, `wfh`, `shifts`, `shift-swaps`, `policies`.
     - **Admin Leaks in ESS:** `/me/assets/depreciations` ("Asset Valuation") and `/me/assets/types` ("Equipment Catalog") should never sit in an Employee Self-Service sidebar.
   - **Good Foundation Already Present:** `/me/dashboard/page.tsx` (`983` LOC) already has 3 tabs (`overview`, `work`, `team`) + live Check-in/Out timer + Quick Apply Leave modal! Expanding this exact pattern into Zoho's `My Space / Team / Organization` paradigm will feel completely natural.
2. **Settings Fragmentation Across 6 Competing Surfaces:**
   - `/tenant/settings` — `HzSettingsOverview` ("18 Categories") + **2,582-line** `TenantSystemSettingsConsole` + POS Retail tab.
   - `/tenant/hrm-setup` — Renders the **exact same `TenantSystemSettingsConsole`** in `mode="hrm-setup"`!
   - `/hr/settings` — **3,073-line monolith** containing **15 sections**, including non-HR items (`invoice-settings`, `ai-settings`, `workspace-branding`, `company-profile`) AND duplicating `departments` (also at `/hr/organization/departments`), `leave-types` (also at `/hr/leave/types`), `salary-settings` (also at `/hr/payroll/setup` & `/hr/payroll/settings`), `approvals` (hardcoded defaults duplicating `/workflow-approvals`), and `custom-fields` (also at `/custom-fields`).
   - `/hr/payroll/setup` (299 LOC) vs `/hr/payroll/settings` (1,204 LOC).
   - `/tenant/modules` — Only toggles 6 coarse ERP suites (`hrms`, `crm`, `projects`, `commerce`, `finance`, `support`); **cannot toggle individual HR services** like Zoho's `Manage Services`!
   - **25+ scattered `*-types`, `*-categories`, `*-templates`, `*-policies` pages** littered across HR operational sidebars.
   - **No Global Settings Search (`Cmd+K` / Settings Search Bar).**

---

## 8. Fairness Check: Where MasterHRMS Already Outperforms Zoho People + Zoho Payroll

MasterHRMS should **preserve and amplify** these genuine competitive advantages while adopting Zoho's IA simplicity:

| Strength | Why MasterHRMS Beats Zoho People + Zoho Payroll |
| --- | --- |
| **1. Single Unified Database (Zero 3-App Sync Tax)** | Zoho requires integrating **Zoho Recruit + Zoho People + Zoho Payroll** separately. Its People↔Payroll sync is strictly **one-way**, locks employee creation inside Payroll, breaks if Pay Period or Processing Day cutoffs drift, omits records with mismatched location/type strings, and has strict sequencing limits on retrospective salary revisions. MasterHRMS owns ATS, Core HR, Attendance, Leave, Assets, Payroll, AND Accounting/GL in **one unified PostgreSQL/Prisma schema**—zero sync drift once duplicate internal APIs are unified. |
| **2. Built-in India Pre-boarding KYC & BGV Rails** | `/hr/recruitment/preboarding` ships native Aadhaar e-KYC (DigiLocker), PAN ITD verification, IMPS Bank Penny-Drop, EPFO UAN lookup, and 4 BGV checks—requiring third-party paid connectors in Zoho People. |
| **3. 36-State All-India Statutory Rule Registry & Gazette Ingestion** | `/hr/payroll/settings` includes a structured 36-State/UT jurisdiction registry with rule versioning, official ministry source links, and live statutory simulation. |
| **4. MoM Payroll Variance Bridge + 2FA OTP Release + AI Payslip Explainability** | `/hr/payroll/runs/[id]` (Paydesk MoM bridge, mover reasons, 2FA OTP release) and `/me/payroll/payslips` (AI quick-explain prompts for tax/deduction changes) surpass Zoho's standard tabular review & static payslip view. |
| **5. Enterprise India Compliance & Frontline Depth** | Native **Shop-Floor Kiosk**, **Field Monitoring & SOS**, **Contract Labour (CLRA)**, **POSH Calendar**, **Earned Wage Access (EWA)**, **Contract Staffing Margin Billing**, and **WhatsApp HR Bot**—none of which ship natively in Zoho People. |

---

## 9. Prioritized MasterHRMS Upgrade Roadmap (Inspired by Zoho People & Zoho Payroll)

### Priority 0 — Immediate Pre-Release / High-Impact Simplifications

| # | Upgrade Pattern | What to Change in MasterHRMS | Quantified Impact |
| --- | --- | --- | --- |
| **P0-1** | **Unify Payroll onto 1 Engine & 4-Step Wizard (Zoho Payroll Pattern)** | Consolidate `/hr/payroll`, `/hr/payroll/dashboard`, `/hr/payroll/command-hub` (deprecate `/api/payroll/cycles` & hardcoded `10/2026`), and `/hr/payroll/runs` onto **one** `/api/v1/hr/payroll/*` engine. Collapse **40 payroll pages → 5–6 clean hubs** (`Home + Setup Checklist`, `Pay Runs [Regular/Off-Cycle/F&F/Contractors]`, `Compensation & Loans`, `Taxes & Statutory`, `Payroll Settings`). Add inline PAN/IFSC/PT warning flags inside Step 1 of the Pay Run Wizard. | **40 → 6 routes (-85%)**; Monthly payroll clicks cut from **25+ clicks / 7+ page hops → ~6 clicks inside 1 wizard**. |
| **P0-2** | **Create 1 Unified Settings Hub + Global Settings Search + `Manage HR Services`** | Replace the 6 competing settings screens (`/tenant/settings`, `/tenant/hrm-setup`, 3,073-line `/hr/settings`, `/hr/payroll/setup`, `/hr/payroll/settings`, and 25+ `*-types`/`*-policies`/`*-templates` sidebar items) with **1 Settings Hub** organized into Zoho's 6 clean pillars (`General & Org`, `Access & Roles`, `HR Services & Modules`, `Policies & Masters`, `Payroll & Statutory`, `Automation & Integrations`) + a **Settings Search bar**. Add granular **HR Service toggles** (enable/disable/rename Attendance, Shifts, LMS, Recruitment, Assets, Field Ops, EWA, CLRA, POSH) so SMB tenants see 8 clean items instead of 150+. | **Eliminates ~45+ clutter routes** from operational sidebars; cuts admin setup discovery time by **>60%**. |
| **P0-3** | **Fix ESS Tax Calculator & POI Upload Gap (`/me/payroll/tax`)** | Add Zoho Payroll's **"Submit & Compare" Old vs. New Tax Regime Calculator** (showing live annual tax & monthly TDS delta) AND add a real **Proof of Investment (POI) file upload widget** per section (80C, 80D, HRA, Sec 24) with Pending / Approved / Rejected status badges and HR remarks. | Closes the #1 functional gap for Indian employees during FY declarations & Jan–Feb POI submission. |

### Priority 1 — Workflow Consolidation & Cognitive Load Reduction

| # | Upgrade Pattern | What to Change in MasterHRMS | Quantified Impact |
| --- | --- | --- | --- |
| **P1-1** | **Collapse ESS into Zoho's 3-Space Navigation + Universal `+` Quick Add** | Refactor `/me/*` from **102 routes (~82 sidebar links) → ~20–24 tabbed hubs** grouped cleanly into **My Space** (`Home`, `My Attendance & Time`, `My Leave`, `My Pay & Tax`, `My Career & Learning`, `My Assets & Helpdesk`, `My Docs & Profile`), **Team** (`Team Hub`, `Approvals`, `Team Calendar`), and **Organization** (`Directory & Org Chart`, `Announcements`, `Holidays & Policies`). Remove duplicate routes (`/me/lifecycle/awards`, `/me/account`, `/me/zoom-meetings`) and strip admin-leaking pages (`/me/assets/depreciations`, `/me/assets/types`). Add a floating/topbar **`+` Quick Add** menu (Apply Leave, Regularize Punch, Submit Claim, Raise Ticket). | **102 → ~22 ESS pages (-78%)**; reduces average employee task navigation from 3–4 clicks to **1–2 clicks**. |
| **P1-2** | **2-Tier Onboarding Flow Builder + Quick-Invite Hire** | Merge the 5 onboarding routes (`onboarding`, `candidate-onboarding`, `preboarding`, `onboarding-checklists`, `check-items`) into **1 Onboarding Studio** supporting conditional flows by Branch/Dept/Employment Type, automatic DoJ initiation, pre-boarding KYC→Employee 1-click conversion, mandatory LMS course binding, and Welcome Feed auto-post. Add a 6-field **"Quick Invite & Self-Onboard"** option ahead of the 2,142-line `/hr/employees/new` form. | **5 → 1 Onboarding Hub (-80%)**; cuts HR data-entry time per hire by **~70%**. |
| **P1-3** | **Attendance & Leave Hub Consolidation + Payroll Cutoff Guardrail** | Merge 17 Attendance + 6 Leave routes into **4 operational hubs** (`Attendance Hub`, `Time Exceptions Queue`, `Shift Roster`, `Leave Hub`) and move policies/devices/types into Settings. Add a live **Payroll Cutoff Banner** ("4 days until cutoff: 7 regularizations & 3 leaves pending") and inline row-level "Regularize" buttons in ESS. | **23 → 4 operational pages (-83%)**; eliminates late-month LOP reconciliation errors. |
| **P1-4** | **Guided 6-Step First-Run Setup Checklist (Tenant & Payroll)** | Mirror Zoho Payroll's `Getting Started` checklist on `/tenant/dashboard` and `/hr/payroll` (`Org & Branches` → `Statutory IDs` → `Pay Schedule` → `Salary Structures` → `Import Employees` → `Run First Payroll`) with live completion checks. | Eliminates dead-end onboarding for new SaaS tenants. |

### Priority 2 — Competitive Feature Parity & Retention Moats

| # | Upgrade Pattern | What to Change in MasterHRMS | Quantified Impact |
| --- | --- | --- | --- |
| **P2-1** | **Upgrade Training Tracker into a True LMS (Zoho People LMS Pattern)** | Evolve `/hr/training/*` (and consolidate 11 pages → 3 hubs: `Catalog & Builder`, `Learning Plans & Batches`, `Completions & Certs`) by adding: (a) multi-lesson Course Builder + **SCORM 1.2/2004 ZIP player**, (b) **Quiz & Question Bank** with auto-grading, (c) **Role/Onboarding Learning Plans**, and (d) **Automated PDF Certificate Issuance** upon completion. | Transforms Training from an unused CRUD log into a competitive corporate LMS rivaling Zoho People Plus. |
| **P2-2** | **Automated Exit-to-F&F Pipeline + Read-Only Alumni Portal** | Collapse 6 exit routes into **1 Offboarding Hub** (`Resignations & Notice` | `Clearance Checklist` | `Exit Interview & Letters` | `F&F Handoff`). Auto-check assigned unreturned Assets as a live clearance gate, auto-draft the F&F Pay Run upon clearance sign-off, auto-generate Relieving/Experience letters, and transition deactivated logins to a **Read-Only Alumni Portal** (payslips, F&F statement, Form 16, relieving letter for 24 months). | Cuts post-exit HR support tickets by **>80%** and prevents unrecovered laptop/asset leakage. |
| **P2-3** | **Actionable HR Copilot (Zia Pattern) + Form 16 Batch DSC Signer** | Connect MasterHRMS's existing AI Suite (`/hr/analytics/people-ai`, `/hr/ai-agents`) into a persistent **ESS/HR Command Bar** capable of executing RBAC-safe actions ("Apply sick leave tomorrow", "Who is off on Friday?", "Show pending regularizations"). Add batch DSC Form 16 signing + 1-click ESS publishing under Taxes & Statutory. | Turns passive AI analytics pages into daily employee/HR utility. |

---

## 10. Sources & Verification References

### MasterHRMS Codebase Evidence Inspected (Read-Only)
- Navigation manifests: `CMS/src/nav/hr-sidebar.ts` (545 LOC), `CMS/src/nav/employee-sidebar.ts` (389 LOC), `CMS/src/nav/tenant-sidebar.ts` (1,065 LOC)
- Route inventory verified via `CMS/src/app/(workspace)/`: `221` HR pages (`40` Payroll, `34` Recruitment, `17` Attendance, `15` Organization, `15` Documents, `14` Lifecycle, `13` Performance, `11` Training, `6` Leave, `5` Assets, `3` Settings), `102` Employee (`/me/*`) pages, `33` Tenant (`/tenant/*`) pages.
- Implementation files inspected:
  - `CMS/src/app/(workspace)/hr/settings/page.tsx` (`3,073` LOC)
  - `CMS/src/components/settings/tenant-system-settings-console.tsx` (`2,582` LOC)
  - `CMS/src/app/(workspace)/tenant/settings/page.tsx`, `tenant/hrm-setup/page.tsx`, `tenant/modules/page.tsx`
  - `CMS/src/app/(workspace)/hr/payroll/page.tsx`, `dashboard/page.tsx`, `command-hub/page.tsx` (`789` LOC), `runs/page.tsx` (`1,306` LOC), `runs/[id]/page.tsx` (`2,111` LOC), `setup/page.tsx` (`299` LOC), `settings/page.tsx` (`1,204` LOC)
  - `CMS/src/app/(workspace)/hr/employees/new/page.tsx` (`2,142` LOC), `hr/recruitment/onboarding/page.tsx`, `candidate-onboarding/page.tsx` (`1,061` LOC), `preboarding/page.tsx` (`877` LOC)
  - `CMS/src/app/(workspace)/hr/attendance/page.tsx`, `hr/leave/page.tsx`, `hr/training/page.tsx`, `hr/training/programs/page.tsx` (`798` LOC), `hr/training/programs/[id]/page.tsx`, `hr/lifecycle/exits/page.tsx` (`301` LOC)
  - `CMS/src/app/(workspace)/me/dashboard/page.tsx` (`983` LOC), `me/payroll/payslips/page.tsx` (`1,098` LOC), `me/payroll/tax/page.tsx` (`295` LOC)

### Zoho People & Zoho Payroll 2025–2026 Research Sources
- Zoho People Documentation & 2025–2026 Feature Releases: Onboarding 5.0 Flow Builder (Candidate Portal & Employee Onboarding), Operations vs. Settings architecture, Manage Services modular toggles, Three-Space Web & Mobile Navigation (`My Space`, `Team`, `Organization`), Zia AI HR Assistant, Attendance/Geofencing/Shifts/Leave Tracker, LMS (SCORM 1.2/2004, Online Tests & Question Banks, Blended Learning, Learning Plans, Mobile Certificates), Performance (KRAs/OKRs/360°), Exit Management & Alumni Service, and Zoho Recruit ↔ Zoho People native conversion.
- Zoho Payroll India/Global Documentation (2025–2026): 9-item Sidebar IA, 6-step Getting Started Setup Checklist, 4-step Pay Run Wizard (`Process` → `Review/Inline Adjust` → `Submit & Approve` → `Record Payment`), Off-Cycle & Full and Final (F&F) Settlement workflows, Statutory Compliance (EPF ₹15k ceiling vs actual, ESI ₹21k auto-cutoff, state PT/LWF, Section 192 TDS, ECR/ESI/24Q generation), Form 16 Signer Tool, ESS IT Declaration ("Submit & Compare" Old vs. New Tax Regime Calculator) & POI Upload workflow, and Zoho People ↔ Zoho Payroll integration/sync rules and constraints.
