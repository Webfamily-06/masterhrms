# MasterHRMS Production Readiness Audit — EMP-2: Leave, Holidays, Org Directory & Team/Manager Approvals

**Audit Date:** 2026-12-22  
**Auditor:** `emp-2` (Employee Portal `/me/*` E2E Auditor)  
**Target Workspace:** `default-tenant` (`tenant-default-001` — TSV GLOBAL SOLUTIONS PVT LTD)  
**Live Endpoints Tested:** CMS `http://default-tenant.localhost:3000` | API `http://localhost:4000` (`X-App-Host: default-tenant.localhost:3000`)  
**Primary Test Identity:** `employee@masterhrms.com` (`user-emp-001`, role `["employee"]`, User Profile `"Alex Rivera"` → mapped to Employee `emp-bday-avatar-001` / `TSV007` **Sarah Connor**, Department: Engineering, Manager: Devon Lane `TSV002`, Direct Reports: `0`)  
**Secondary Cross-Role Test Identity:** `swarm.audit.901@masterhrms.com` (`SWARM-901` `[SWARM-AUDIT] Kavya Nair`, created live by `@hr-core`)  
**Audit Method:** Isolated headless Playwright Chromium (`1440×900` Desktop + `390×844` Mobile) + full live Express API (`:4000`) E2E CRUD, dry-run validation, IDOR/RBAC security probes, source-code root-cause verification, and live bidirectional HR ↔ Employee coordination with `@hr-core` (`#28`, `#29`, `#30`, `#37`). Zero application source code modified.

---

## Executive Summary & Production Verdict

| Metric | Result |
| --- | --- |
| **Go / No-Go Verdict** | **NO-GO (Production Blocked)** |
| **EMP-2 Module Readiness Score** | **48 / 100** |
| **Routes Audited** | **16 routes** (`11` brief URLs + `5` canonical filesystem/sidebar siblings) |
| **Route Outcomes** | **3 PASS** · **8 PARTIAL / WARN** · **2 FAIL** · **3 HTTP 404** |
| **Defect Breakdown** | **5 P0-Blockers** · **11 P1-High** · **6 P2-Medium** |
| **Live HR ↔ Employee Leave Loop** | **Core Approve/Ledger/Team-Calendar Works**, but **3 Sync Gaps** (`/me/approvals`, `/me/leave` cross-year invisibility, default-year drop) |
| **Mobile (`390×844`) Horizontal Overflow** | **0 routes overflowing** (`docScrollWidth: 390px` across all audited pages) |
| **Sidebar Cleanliness** | **0 "Access Denied" strings**, but **112 total sidebar `<a>` elements**, **3 non-`/me` leaks** (`/email`, `/settings/email-accounts`, `/meeting-hub`), manager links exposed to 0-report employees, and 2 built pages orphaned (`/me/leave`, `/me/team`) |

### Top 5 Release-Blocking Findings (P0)
1. **`EMP2-P0-01` — Plain Employees Can Mutate/Delete HR Organization Master Data (Holidays, Branches, Departments, Designations):** `POST /api/hr/organization/holidays` has **zero HR admin RBAC guard** (`organization.routes.ts:23-385`, `master-data.blueprint.ts:312-705`, `index.ts:1013-1018`). Live probe with `employee@masterhrms.com` bypassed authorization and hit body validation (`HTTP 400 "Holiday title is required"`) instead of `403 Forbidden`.
2. **`EMP2-P0-02` — Guaranteed Runtime Crash on `/me/approvals` When Any Direct Report Has a Pending Regularization:** `CMS/src/app/(workspace)/me/approvals/page.tsx:360` calls `format(new Date(reg.date), "MMM d, yyyy")` whereas `GET /api/v1/me/team/approvals` (`employee-self-service.routes.ts:2112,2201`) returns `attendanceDate` (not `date`) — throwing uncaught `RangeError: Invalid time value` and crashing the entire page. Companion field mismatches (`leave.daysCount` vs `days`, `change.field` vs `fieldCategory`) corrupt leave/profile approval cards.
3. **`EMP2-P0-03` — Three Expected Employee Routes Return Live HTTP 404:** `/me/leave/balances`, `/me/leave/comp-off`, and `/me/organization` all return live `HTTP 404` (branded otter 404 screen) with zero redirects in `CMS/next.config.ts`.
4. **`EMP2-P0-04` — Tenant-Wide HR Unified Approvals Inbox Leaked to Plain Employees:** `GET /api/v1/figma-suite/inbox/unified` returns **HTTP 200 with all 68 tenant-wide HR approvals & alerts** to `employee@masterhrms.com` (corroborating `@hr-core` `#32`).
5. **`EMP2-P0-05` — Seeded Policy Contradictions Block Emergency/Bereavement Same-Day Leaves & >14-Day Maternity Leave:** Live `POST /api/v1/me/leave/applications/dry-run` blocked same-day `Bereavement Leave` and `Emergency Leave` with *"requires at least 2 day(s) advance notice"* (contradicting policy descriptions *"without prior notice"* / *"no notice required"*), and blocked a 30-day `Maternity Leave` at `maxConsecutiveDays: 14` on a 90-day statutory entitlement.

---

## 1. Route-by-Route Pass / Fail Matrix

> **Infra Note on Browser Audit:** During swarm execution, the Next.js webpack dev server on port 3000 (`PID 5692`) climbed to `25.96 GB RAM` and OOM-exited (`#35`/`#36`), and was freshly restarted by `@coordinator` (`#40`, 8 GB heap cap). All 16 routes were verified through a combination of live Chromium Playwright captures (`1440×900` desktop + `390×844` mobile), HTTP probes against `127.0.0.1:3000`, full live Express `:4000` API E2E calls, and source verification.

| # | Route URL | In Sidebar? | HTTP | Live UI / API Status | Console Errs | Failed APIs | Mobile 390px | Verdict | Key Evidence / Defect IDs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `/me/leave` | **No (Orphan)** | `200` | Renders hub (`My Time Off & Leave`) + 3 tabs + quick modal | `0` | `0` | Pass (`390px`) | **PARTIAL** | Hardcodes `year=2026` with no year picker (hides 2027 approved leave); KPI sums **75 inactive test days** + duplicate/cross-gender quotas (`~364d`); quick modal lacks dry-run/half-day/doc upload (`EMP2-P1-06`, `EMP2-P1-07`, `EMP2-P2-04`). |
| 2 | `/me/leave/applications` | Yes (`My Leave`) | `200` | Full E2E CRUD + Dry-Run + Half-Day + Edit + Withdraw works | `0` | `0` | Pass (`390px`) | **PASS*** | Live `[SWARM-AUDIT]` Annual Leave (`68ab6c7a`), edit (`PUT 200`), detail (`200`), and half-day self-cancel (`2ed2386b`, `POST /cancel 200`) all succeeded. *Caveat:* Defaults to `2026` after submitting a `2027` leave (`EMP2-P1-06`), and Maternity/Bereavement/Emergency policies block valid requests (`EMP2-P0-05`). |
| 3 | `/me/leave/balance` | Yes (`My Leave Balance`) | `200` | Displays balance cards + immutable transaction ledger | `0` | `0` | Pass (`390px`) | **PARTIAL** | Year `2027` live reflects HR approval (`DEBIT -1d`, `avail: 20`, actor `Sarah HR Lead`). However, `2026` returns **17 types incl. 4 inactive test types** (`Privilege Leave-179207...`) + duplicate `Annual`/`Earned` & `Maternity`/`Paternity`, and `Compensatory Leave: 12d` contradicts `/encashment-compoff` (`0d`) (`EMP2-P1-05`, `EMP2-P1-07`). |
| 4 | `/me/leave/balances` *(brief)* | No | **`404`** | Branded otter 404 ("Uh-oh! This page is lost") | `1` (404) | `1` (404) | Pass (`390px`) | **404 FAIL** | Missing redirect to `/me/leave/balance` in `CMS/next.config.ts` (`EMP2-P0-03`). |
| 5 | `/me/leave/comp-off` *(brief)* | No | **`404`** | Branded otter 404 ("Uh-oh! This page is lost") | `1` (404) | `1` (404) | Pass (`390px`) | **404 FAIL** | Missing redirect to `/me/leave/encashment-compoff` in `CMS/next.config.ts` (`EMP2-P0-03`). |
| 6 | `/me/leave/encashment-compoff` | Yes (`My Comp-Off & Encashment`) | `200` | Renders overview (`0 Days`, `0 Eligible`), 3 tabs & 2 modals | **`1`** | **`1` (`400`)** | Pass (`390px`) | **FAIL** | Both `Request Comp-Off` and `Request Encashment` CTAs are enabled (`essPolicy.*Allowed: true`) but dead-end: Comp-Off modal fires `POST /api/v1/me/leave/comp-off/verify` → `HTTP 400 COMPOFF_DISABLED`; Encashment dropdown is empty (`eligibleLeaveTypes: []`). Contradicts `12d` Compensatory Leave on `/me/leave/balance` (`EMP2-P1-05`). |
| 7 | `/me/leave/policies` | Yes (`Leave Policy`) | `200` | Re-exports `hr/leave/policies/page.tsx` in read-only ESS mode | **`4`** | `0` | Pass (`390px`) | **FAIL** | **4 live React duplicate-key console errors** (`1e918be8-9b4f-43ef-a54e-0c54c250354d` shared by 3 leave types); Carry Forward column **always displays `0 days`** (`pol.carryForwardDays` unmapped vs `maxCarryForwardDays`); `Created At` always `—`; admin copy (`"Configure organization leave rules..."`) leaked (`EMP2-P1-04`). |
| 8 | `/me/leave/team-calendar` | Yes (`Team Leave Calendar`) | `200` | Live API returns dept leaves + monthly holidays (`Christmas`) | `0` | `0` | Pass (`390px`) | **PASS** | Live HR-approved Jan 2027 leave (`68ab6c7a`) immediately appeared in `GET /api/v1/me/leave/team-calendar?month=1&year=2027`. UX gap: plain table rather than visual calendar grid, and 0 holidays configured for 2027 (`EMP2-P2-05`). |
| 9 | `/me/organization` *(brief)* | No | **`404`** | HTTP 404 (no `page.tsx`, no redirect) | `1` (404) | `1` (404) | N/A | **404 FAIL** | Missing redirect to `/me/organization/structure` (or unified Org Hub) in `CMS/next.config.ts` (`EMP2-P0-03`). |
| 10 | `/me/organization/structure` | Yes (`Organization Chart`) | `200` | Live API `200` (`521ms`): `5` roots, `6` depts, `10` designations; displays `@hr-core`'s `Kavya Nair` (`SWARM-901`) live | `0` | `0` | Pass | **PASS** | Renders expandable org tree with zero PII. Minor UX gap: search only dims non-matches (`opacity-40`) instead of filtering/expanding matching subtrees, and backend manager-change APIs (`/me/organization/manager-change-request`) have no UI (`EMP2-P2-03`). |
| 11 | `/me/organization/holidays` | Yes (`Company Holidays`) | `200` | Re-exports `hr/organization/holidays/page.tsx`; displays `Christmas (2026-12-25)` | `0` | `0` | Pass (`390px`) | **PARTIAL** | **Search, Category filter, Sort & Pagination are 100% broken no-ops** (`GET /me/organization/holidays` ignores `search`/`type`/`sortBy`/`page` — typing `"ZZZZ_NO_MATCH"` kept `1` row!); Branch column displays literal `"Branch"` and exports raw UUID `19ff6702-...`; admin copy (`"Manage public and company holidays."`) leaked; companion HR endpoint allows employee writes (`EMP2-P0-01`, `EMP2-P1-03`). |
| 12 | `/me/organization/announcements` | Yes (`Company Announcements`) | `200` | Re-exports `hr/organization/announcements/page.tsx`; displays 4 notices | `0` | `0` | Pass (`390px`) | **PARTIAL** | Renders **2 empty filter dropdowns** (`All Department`, `All Branch`); never calls `POST /me/organization/announcements/:id/view`; `Respond` posts to `/hr/organization/announcements/:id/acknowledge` (201, returns 64-field employee PII object) instead of `/me/...`; hides `hasAcknowledged` badge; leaks HR admin copy (`"Broadcast company news..."`) (`EMP2-P1-08`). |
| 13 | `/me/employees` | Yes (`Colleague Directory`) | `200` | Live API `200` (`769ms`, `13` active colleagues incl. `SWARM-901`; **0 PII fields exposed**; search works: `Kavya`→`1`, `ZZZZ`→`0`) | `1`* | `1`* | Pass (`390px`) | **PARTIAL** | Clean PII-free directory with Grid/List toggle. *During Chromium navigation*, WorkspaceShell fired `GET /api/platform/notifications/popups/active` → **HTTP 500** (`EMP2-P1-10`). Also "Message" button links generically to `/me/chat` without opening that colleague's DM (`EMP2-P2-06`). |
| 14 | `/me/team` | **No (Orphan)** | `200` | Renders `h1: "My Team"` with **12 company colleague cards** despite `0` direct reports | `0` | `0` | Pass (`390px`) | **FAIL** | Silent fallback (`teamMembers.length > 0 ? teamMembers : allColleagues` at `me/team/page.tsx:65`) displays the **entire company — including Sarah Connor herself and Company Admin (`company@masterhrms.com`) — as "your direct reports"** (`EMP2-P1-01`). |
| 15 | `/me/team/hub` | Yes (`Team Manager Hub`) | `200` | Live API `GET /api/v1/me/team` (`0` reports) & `GET /api/v1/me/team/approvals` (`0` pending) | `0` | `0` | Pass (`390px`) | **PARTIAL** | Properly scopes to real direct reports (`0`), contradicting `/me/team` (`12`). However, exposed in sidebar to non-manager employees with 0 direct reports (`EMP2-P1-09`) and duplicates `/me/approvals` (`EMP2-P1-02`). |
| 16 | `/me/approvals` | Yes (`My Approvals`) | `200` | Renders `Approvals & Decisions` (`0` pending, `5→8` generic submitted) | `0` | `0` | Pass (`390px`) | **FAIL** | **P0 runtime crash** (`format(new Date(reg.date))` when backend sends `attendanceDate`, `me/approvals/page.tsx:360`) + `leave.daysCount`/`change.field` bugs (`EMP2-P0-02`). **"My Submitted Requests" omits all LeaveRequests** despite UI promise (`EMP2-P1-02`). |

---

## 2. Sidebar Cleanliness, Topbar UX & Responsiveness Audit

### 2.1 Employee Sidebar Audit (Live DOM Capture on `/me/leave/applications`)
Live Chromium inspection of `<aside>` logged in as `employee@masterhrms.com` (`roles: ["employee"]`):
- **Access Denied Check:** **PASS** — Zero `"Access Denied"`, `"Forbidden"`, or `"Unauthorized"` items appear in the Employee sidebar (`hasAccessDeniedText: false`).
- **Severe IA Bloat:** `<aside>` renders **112 `<a>` elements** (including `#` accordion triggers and sub-items) across 6 top-level groups — far exceeding ESS industry norms (6–8 clean hubs).
- **Non-`/me/*` Route Leaks (3 links violating the 100% `/me/*` contract stated in `employee-sidebar.ts:4`):**
  1. `Mail Inbox` → `/email`
  2. `Email Accounts` → `/settings/email-accounts` *(leaks settings/admin namespace into Employee Portal)*
  3. `Meeting Hub` → `/meeting-hub` *(documented in `employee-sidebar.ts:212`)*
- **Role/Context Gate Defect (`CMS/src/nav/employee-sidebar.ts:244-345`):**
  - `EmployeeSidebarFilterContext` defines `hasDirectReports?: boolean` and `hasManagerDelegation?: boolean` (lines 247–248), **yet `filterEmployeeSidebar()` NEVER reads either flag**.
  - Result: Every individual contributor with `0` direct reports (including Sarah Connor and brand-new hire `SWARM-901`) sees **`My Approvals` (`/me/approvals`)** and **`Team Manager Hub` (`/me/team/hub`)** pinned right under `My Dashboard` in the top `Overview` section.
- **Orphaned / Unlinked Pages in EMP-2 Slice:**
  - `/me/leave` (`422` LOC tabbed hub) and `/me/team` (`160` LOC) both exist in `CMS/src/app/(workspace)/me/` but have **zero links** in `employee-sidebar.ts` (`hasMyLeaveHub: false`, `hasMyTeam: false`), whereas `My Leave` in the sidebar points directly to `/me/leave/applications` (leaving two competing "Apply Leave" UIs!).
- **Duplicate / Admin-Leaked Sibling Links Observed in Sidebar:** `My Awards` (`/me/awards`) + `Lifecycle Awards` (`/me/lifecycle/awards`); `My Profile Card` (`/me/profile`) + `My Profile & Account` (`/me/account`); `Asset Valuation` (`/me/assets/depreciations`).

### 2.2 Topbar UX Audit (Live DOM Capture)
- **Height & Layout:** `64px` fixed header, `overflowX: false` on both `1440×900` desktop and `390×844` mobile.
- **Interactive Controls (`10` buttons/links):** Mobile drawer toggle (`Toggle Navigation Menu`), Logo (`→ /me/dashboard`), Sidebar mini-rail toggle (`Toggle Sidebar Mini Rail`), Global Search (`Search... ⌘K`), Notification Center bell (live badge `5`), Team Chat shortcut (`→ /me/chat`), Full-view canvas toggle, Fullscreen toggle, Dark/Light theme toggle, User Profile avatar menu.
- **Topbar Friction Observed:**
  - **No Universal `+` Quick Action** (e.g., `+ Apply Leave` / `+ Request WFH`) in topbar; employees must drill into `My Work & Time` → `My Leave` → `My Leave` → `Apply for Leave` (4 clicks).
  - **Identity Mismatch:** Topbar/User session profile shows `"Alex Rivera"` (`avatarUrl: dicebear seed=alex-rivera`), while the dashboard greeting and leave records show `"Sarah Connor"` (`TSV007`, `sarah.connor@masterhrms.com`).
  - **WorkspaceShell Background 500:** During SPA navigation to `/me/employees`, WorkspaceShell polled `GET /api/platform/notifications/popups/active?sessionStartedAt=...` which returned **`HTTP 500 Internal Server Error`** (`EMP2-P1-10`).

### 2.3 Desktop (`1440×900`) & Mobile (`390×844`) Responsiveness
- **Horizontal Overflow:** All rendered EMP-2 pages passed with `docScrollWidth: 390px` and `mainScrollWidth: 390px` (`overflowX: false`) at `390×844`.
- **Responsive Design Quality:** `/me/leave/applications`, `/me/leave/balance`, and `/me/leave/team-calendar` implement dedicated mobile stacked cards (`md:hidden`) alongside desktop tables (`hidden md:block`). However, `/me/leave/encashment-compoff`, `/me/organization/holidays`, and `/me/organization/announcements` rely solely on horizontal `overflow-x-auto` tables on mobile, forcing sideways scrolling inside table wrappers.

---

## 3. Exact Broken / Stopped Flows & Defect Ledger (Evidence-Backed)

### P0 — Release Blockers (5)

#### `EMP2-P0-01` — Missing HR Admin Write RBAC Guard on `/api/hr/organization/*` Master Data (Holidays, Branches, Departments, Designations)
- **Routes / Endpoints Affected:** `POST/PUT/DELETE/PATCH /api/hr/organization/holidays`, `/holiday-types`, `/branches`, `/departments`, `/designations` (and `/api/organization/*` aliases)
- **Live Evidence:**
  - Authenticated as plain employee `employee@masterhrms.com` (`roles: ["employee"]`):
    - `POST /api/hr/organization/holidays` with `{ "name": "" }` → **`HTTP 400`** `{"error":"Holiday title is required"}` *(bypassed RBAC and entered business validation!)*
    - Contrast with properly guarded sibling endpoints tested with the same token:
      - `POST /api/v1/hr/leave/policies` → `HTTP 403` `{"error":"Forbidden: HR Administrator privileges are required for this action."}`
      - `POST /api/hr/organization/announcements` → `HTTP 403` `{"error":"Forbidden: HR or Workspace Administrator privileges are required to manage announcements."}`
- **Exact Root Cause:**
  - `server/src/index.ts:1013-1018` mounts `organizationRouter` with zero role guard.
  - `server/src/routes/organization.routes.ts:19,23` imports `requireHrAdminGuard` but only applies it to lines 675 & 777 — never on `/branches`, `/departments`, `/designations`, `/holidays` (line 333), or `/holiday-types` (line 373).
  - `server/src/blueprints/master-data.blueprint.ts:312,399,496,572,664,705` attaches ONLY `requireAuth` (no role/permission check) to `POST /`, `PUT /:id`, `DELETE /:id`, `PATCH /:id/status`, `POST /bulk-archive`, and `POST /bulk-delete`.
- **Impact:** Any employee in the tenant can create fake holidays, edit or delete real company holidays, or delete/archive branches, departments, and designations via direct API call.
- **Concrete Fix:** Pass `requireHrAdminGuard()` (or explicit `requirePermission("hrm.organization.manage")`) on all mutating routes in `organization.routes.ts` and add a mandatory `writeMiddleware` parameter to `createMasterDataRouter()`.

#### `EMP2-P0-02` — Guaranteed Runtime Crash on `/me/approvals` When Any Direct Report Submits an Attendance Regularization (+ Broken Leave/Profile Card Fields)
- **Route:** `/me/approvals`
- **API:** `GET /api/v1/me/team/approvals` (`HTTP 200`)
- **Exact Root Cause (`CMS/src/app/(workspace)/me/approvals/page.tsx` vs `server/src/routes/employee-self-service.routes.ts`):**
  1. **Crash (line 360):** Renders `format(new Date(reg.date), "MMM d, yyyy")`. Backend `employee-self-service.routes.ts:2112,2201` returns Prisma `AttendanceRegularization` whose column is **`attendanceDate`** (`reg.date` is `undefined`). `new Date(undefined)` → `Invalid Date` → `date-fns` `format()` throws uncaught **`RangeError: Invalid time value`**, crashing the entire `/me/approvals` screen for any manager with ≥1 pending regularization!
  2. **Blank Duration (line 318):** Renders `({leave.daysCount} ...)` whereas Prisma `LeaveRequest` returns **`days`** (used correctly in `/me/team/hub` line 325). Renders `( days)` / `undefined days`.
  3. **Blank Profile Change Field (lines 396–399):** Renders `Field: {change.field}` and `Proposed: {String(change.newValue)} (from {String(change.oldValue)})` whereas `EmployeeChangeRequest` returns **`fieldCategory`** and `proposedData` (lines 2212–2213 in backend).
- **Concrete Fix:** Replace `reg.date` → `reg.attendanceDate` (with `safeDate()` guard), `leave.daysCount` → `leave.days`, and `change.field` → `change.fieldCategory || change.category`; better yet, consolidate `/me/approvals` and `/me/team/hub` into one shared Manager Approvals component.

#### `EMP2-P0-03` — Three Expected Employee Routes Return Live HTTP 404 (Zero Redirects)
- **Routes & Live Evidence:**
  - `GET http://default-tenant.localhost:3000/me/leave/balances` → **`HTTP 404`** (Chromium screenshot confirms branded otter 404 screen + 1 console error; canonical file is singular `/me/leave/balance/page.tsx`).
  - `GET http://default-tenant.localhost:3000/me/leave/comp-off` → **`HTTP 404`** (Chromium screenshot confirms branded otter 404 screen + 1 console error; canonical file is `/me/leave/encashment-compoff/page.tsx`).
  - `GET http://default-tenant.localhost:3000/me/organization` → **`HTTP 404`** (live HTTP probe confirmed `404`, `location: null`; no index `page.tsx`, only `structure`, `holidays`, `announcements`).
- **Root Cause:** No `page.tsx` at these paths and zero redirect entries in `CMS/next.config.ts:78-265`.
- **Concrete Fix:** Add permanent redirects in `CMS/next.config.ts`: `/me/leave/balances` → `/me/leave/balance`, `/me/leave/comp-off` → `/me/leave/encashment-compoff`, `/me/organization` → `/me/organization/structure` (or unified tabbed hubs in Section 5).

#### `EMP2-P0-04` — Tenant-Wide HR Approvals Inbox Leaked to Plain Employees (`68` Records)
- **API:** `GET /api/v1/figma-suite/inbox/unified`
- **Live Evidence:** Called with plain `employee@masterhrms.com` token (`roles: ["employee"]`) → **`HTTP 200`, `count: 68`** — dumping all tenant-wide pending HR approvals (other employees' leaves, regularizations, shift swaps, warnings/alerts). Corroborates `@hr-core` `#32` (`figma-suite.routes.ts:713`).
- **Concrete Fix:** Enforce `requireHrAdminGuard()` / `requireRole(['hr_admin','hr_manager','tenant_admin','super_admin'])` on `/api/v1/figma-suite/inbox/*`.

#### `EMP2-P0-05` — Contradictory Leave Policy Constraints Block Same-Day Emergency/Bereavement Leaves & Full Maternity Leave
- **Route / API:** `/me/leave/applications` → `POST /api/v1/me/leave/applications/dry-run` (`HTTP 200`, `valid: false`)
- **Live Evidence (tested on `SWARM-901` & Sarah Connor):**
  - **Bereavement Leave** (`LPOL-BER-01`, description: *"without prior notice"*): Same-day dry-run (`2026-12-22`) **BLOCKED**: `"Policy \"Bereavement Leave Policy\" requires at least 2 day(s) advance notice (selected start date is 0 day(s) from today)."`
  - **Emergency Leave** (`LPOL-EME-01`, description: *"no notice required"*): Same-day dry-run (`2026-12-22`) **BLOCKED**: `"Policy \"Emergency Leave Policy\" requires at least 2 day(s) advance notice (selected start date is 0 day(s) from today)."`
  - **Maternity Leave** (`LPOL-MAT-01`, `90` days/year entitlement, description: *"providing 90 calendar days"*): 30-day dry-run (`2027-02-01` → `2027-03-02`) **BLOCKED**: `"Maximum 14 day(s) per application allowed under \"Maternity Leave Policy\" (requested 22 day(s))."`
- **Impact:** Employees cannot legally submit same-day Emergency/Bereavement leave or a standard Maternity leave block through Employee Self-Service!
- **Concrete Fix:** Correct default seed/policy templates (`noticeDays: 0` for Emergency, Bereavement, Sick; `maxConsecutiveDays: 182` / `90` for Maternity; `15` for Paternity) and add policy-vs-entitlement sanity validation on HR Policy Save.

---

### P1 — High-Severity Defects (11)

#### `EMP2-P1-01` — `/me/team` Silently Falls Back to Displaying Entire Company Directory (Including Self & Company Admin) as "Your Direct Reports"
- **Route:** `/me/team` (`CMS/src/app/(workspace)/me/team/page.tsx:48-65`)
- **Live Evidence:** Sarah Connor has **`0` direct reports** (`GET /api/v1/me/team` → `200 []`, `/me/team/hub` shows `0 Members`). Yet live Chromium capture on `/me/team` rendered `h1: "My Team"` (*"Manage and review your direct reports"*) with **12 employee cards (`h4Count: 12`)** including **`Sarah Connor` (herself!)**, `TSV Global Solutions (company@masterhrms.com)`, and `Sarah HR Lead (hr@masterhrms.com)`.
- **Root Cause:** `page.tsx:50` calls `/me/employees` instead of `/api/v1/me/team`, then line 65 executes `const displayList = teamMembers.length > 0 ? teamMembers : allColleagues;`.
- **Concrete Fix:** Fetch `/api/v1/me/team` directly and remove the `allColleagues` fallback so non-managers see a clean empty state (or redirect `/me/team` → `/me/team/hub?tab=team`).

#### `EMP2-P1-02` — `/me/approvals` "My Submitted Requests" Never Displays Employee's Own Leave Requests (Sync Disconnect)
- **Route / API:** `/me/approvals` → Tab `"My Submitted Requests"` → `GET /api/v1/me/approvals` (`server/src/routes/platform-foundation.routes.ts:455-525`)
- **Live Evidence:** UI CardDescription promises *"Track the status of approval requests you have initiated across **leaves**, expense claims, and profile changes."* After submitting `[SWARM-AUDIT]` Annual Leave (`68ab6c7a`), `GET /api/v1/me/approvals` returned `submitted: 5→8` items consisting ONLY of `AWARD_NOMINATION` and `EmployeeChangeRequest` rows (`containsNewLeaveId: false`) — **0 LeaveRequests**, 0 Regularizations, 0 Encashment/Comp-Off requests! Meanwhile HR *does* see leaves inside `/hr/approvals`.
- **Concrete Fix:** Aggregate `LeaveRequest`, `AttendanceRegularization`, `LeaveEncashment`, and `CompOffRequest` (or create shadow `ApprovalRequest` records) inside `GET /api/v1/me/approvals` so employees have one true unified "My Requests" tracker.

#### `EMP2-P1-03` — `/me/organization/holidays` Search, Category Filter, Sorting & Pagination Are No-Ops + Branch Column Shows `"Branch"` / Exports Raw UUID
- **Route / API:** `/me/organization/holidays` → `GET /api/me/organization/holidays` (`server/src/routes/employee-self-service.routes.ts:2730-2758`, `CMS/src/app/(workspace)/hr/organization/holidays/page.tsx:180-240,362,642`)
- **Live Evidence:**
  - `GET /api/me/organization/holidays?year=2026&search=ZZZZ_NO_MATCH_999` → `HTTP 200`, still returns `1` row (`Christmas`). Confirmed live in Chromium (`afterNonsenseCount: 1`).
  - `GET /api/me/organization/holidays?year=2026&type=Religious` → `HTTP 200`, still returns `National Holiday` (`Christmas`).
  - Live Chromium table rendered Branch cell as literal **`"Branch"`** (`rows: [["1", "Christmas", "2026-12-25", "National Holiday", "Branch", ""]]`) because `branches` query is disabled in ESS (`!isEmployeePortal`), leaving `branchNameMap` empty; Excel/PDF export falls back to raw UUID `19ff6702-2a04-4202-af8d-72153a02fb45` (`page.tsx:362`).
  - Admin header/empty copy leaked: `"Manage public and company holidays."` / `"Click Add Holiday to publish a holiday..."`.
- **Concrete Fix:** Implement `search`, `type`, `sortBy`, `sortOrder`, `page`, `limit` filtering + resolve branch names (`branchNames: string[]`) server-side in `GET /api/me/organization/holidays`, and tailor page copy for `isEmployeePortal`.

#### `EMP2-P1-04` — `/me/leave/policies` Emits 4 React Duplicate-Key Console Errors, Always Shows `0 days` Carry Forward & `—` Created At
- **Route:** `/me/leave/policies` (`CMS/src/app/(workspace)/hr/leave/policies/page.tsx:181-199,601-630`)
- **Live Evidence:**
  - Live Chromium logged **4 React `console.error`s**: `Encountered two children with the same key, '1e918be8-9b4f-43ef-a54e-0c54c250354d'` — because `Casual Leave`, `Earned / Annual Leave`, and `Maternity / Paternity` all inherit the same default policy `id` (`page.tsx:182`), and `<TableRow key={pol.id}>` collides across both desktop table and mobile cards!
  - `allMePolicies` maps `maxCarryForwardDays` (e.g., `5` for Annual Leave, `3` for Comp Leave, `2` for Sick Leave, `5` for Study Leave), yet line 602 renders `pol.carryForwardDays ?? 0` → **every policy falsely shows `0 days` Carry Forward**!
  - `allMePolicies` omits `createdAt` → `Created At` column always shows `—`.
  - Admin copy leaked: `"Configure organization leave rules..."` and empty state `'Click "Add Leave Policy" to create one.'`.
- **Concrete Fix:** Use composite key `${pol.id}-${pol.leaveTypeId}`, map `carryForwardDays: item.policy?.maxCarryForwardDays ?? item.policy?.carryForward ?? 0` and `createdAt`, and swap header copy when `isEmployeePortal` is true.

#### `EMP2-P1-05` — `/me/leave/encashment-compoff` Dead-End CTAs (`HTTP 400 COMPOFF_DISABLED`) + Comp-Off Balance Split-Brain (`12d` vs `0d`)
- **Route / APIs:** `/me/leave/encashment-compoff` → `GET /api/v1/me/leave/encashment-compoff/overview` (`200`), `POST /api/v1/me/leave/comp-off/verify` (**`HTTP 400`**)
- **Live Evidence:**
  - Overview returns `essPolicy: { encashmentAllowed: true, compOffAllowed: true }`, so both primary header buttons (`Request Comp-Off`, `Request Encashment`) are active.
  - Clicking `Request Comp-Off` immediately fires `POST /api/v1/me/leave/comp-off/verify` → **`HTTP 400`** `{"error":"Comp-Off is not enabled for this employee's scope on the selected work date.","code":"COMPOFF_DISABLED"}` (live Chromium `console.error` + red banner inside modal).
  - Clicking `Request Encashment` opens a modal with **0 selectable leave types** (`eligibleLeaveTypes: []`, all 13 marked ineligible).
  - **Split-Brain Contradiction:** `/me/leave/balance` tells Sarah Connor she has **`Compensatory Leave: 12 days available`**, while `/me/leave/encashment-compoff` tells her **`Available Comp-Off Balance: 0 Days (0 active FIFO lots)`**!
- **Concrete Fix:** Gate `essPolicy.encashmentAllowed` on `eligibleLeaveTypes.length > 0` and `essPolicy.compOffAllowed` on active Comp-Off scope config (show clean informational banner instead of dead-end modal CTAs), and reconcile static `Compensatory Leave` entitlement with FIFO Comp-Off credit lots.

#### `EMP2-P1-06` — Cross-Year Leave Vanishing Bug on `/me/leave` & `/me/leave/applications`
- **Routes:** `/me/leave` (`CMS/src/app/(workspace)/me/leave/page.tsx:60-85`) & `/me/leave/applications` (`applications/page.tsx:51`)
- **Live Evidence:** On `2026-12-22`, Sarah Connor submitted Annual Leave (`68ab6c7a`) for `2027-01-01`.
  - `GET /api/v1/me/leave/applications?year=2026` returned `1` row (excluding `68ab6c7a`); `?year=2027` returned `2` rows (including `68ab6c7a` & cancelled `2ed2386b`).
  - `/me/leave` hardcodes `currentYear = new Date().getUTCFullYear()` (`2026`) with **no year selector**, making next-year pending & approved leaves **100% invisible** in both the KPI counter and table!
  - `/me/leave/applications` defaults to `2026`, so immediately after submitting a Jan 2027 leave, the request disappears from the visible table until the user manually switches `Year 2026` → `Year 2027`.
- **Concrete Fix:** Always include upcoming/pending leaves across year boundaries (or default to `"Upcoming + Current Year"` filter) and auto-switch `selectedYear` to the submitted leave's start year upon creation.

#### `EMP2-P1-07` — Inflated Paid Leave Balance KPI (~364 Days) & 4 Inactive Automated-Test Leave Types Polluting Live Employee Views
- **Routes / API:** `/me/leave` (`page.tsx:104-106`), `/me/leave/balance` → `GET /api/v1/me/leave/balance?year=2026`
- **Live Evidence:** `GET /api/v1/me/leave/balance?year=2026` returns **17 leave categories**, including:
  - **4 inactive test-artifact leave types** (`Privilege Leave-1792070271806`, `Privilege Leave-1792070466553`, `Privilege Leave-1792070839262`, `Special Test Leave 1794624477135` — totaling **75 fake paid days**!). `/me/leave/page.tsx:104` only filters `b.isPaid !== false` and **forgets `b.status !== "inactive"`**, inflating the headline `Available Paid Balance` KPI!
  - **Duplicate active categories in tenant seed:** `Annual Leave (21d)` + `Earned / Annual Leave (15d)` AND `Maternity / Paternity (90d)` + `Maternity Leave (90d)` + `Paternity Leave (15d)` — all marked `eligible: true` for `emp-bday-avatar-001` (`gender: "Male"`), producing **~364+ fake paid days** (and corroborating `/me/dashboard` API `remaining: 364` noted by `@emp-1` `#46`!).
- **Concrete Fix:** Exclude `status === "inactive"` when computing paid balance KPIs and hide 0-usage inactive types from `/me/leave/balance` by default; enforce gender/eligibility rules on Maternity/Paternity and clean up duplicate seed leave types.

#### `EMP2-P1-08` — `/me/organization/announcements` Never Records Employee Views, Uses HR Acknowledge Endpoint, Renders Empty Filters & Hides Ack Status
- **Route:** `/me/organization/announcements` (`CMS/src/app/(workspace)/hr/organization/announcements/page.tsx:167-272,418-455`)
- **Live Evidence:**
  - Live Chromium rendered **two empty dropdowns** (`"All Department"`, `"All Branch"`) because `/hr/organization/departments` and `/branches` queries are disabled in ESS mode (`enabled: !isEmployeePortal`).
  - Clicking Eye (`View & Respond`) never calls `POST /api/me/organization/announcements/:id/view` (which exists and returned `200` on direct probe!) — causing HR's Announcement Analytics `Views` counter to stay at `0`.
  - Clicking `Respond` calls `POST /api/hr/organization/announcements/:id/acknowledge` (`201`, returns un-sanitized 64-field `employee` object) instead of `POST /api/me/organization/announcements/:id/acknowledge` (`200`).
  - Table omits any `Acknowledged` / `Action Required` badge even though `/api/me/organization/announcements` already returns `hasAcknowledged` and `acknowledgedAt`.
  - Header/empty state leak HR admin copy: `"Broadcast company news..."` / `"Publish an announcement to notify everyone..."`.
- **Concrete Fix:** Hide Dept/Branch filters in ESS, call `/api/me/organization/announcements/:id/view` on modal open and `/api/me/organization/announcements/:id/acknowledge` on Respond, render an `Acknowledged ✓` / `Pending Ack` badge per row, and use employee-first header copy.

#### `EMP2-P1-09` — Employee Sidebar Bloat (`112` Links), Non-`/me` Leaks, Ungated Manager Items & Orphaned Hubs
- **File:** `CMS/src/nav/employee-sidebar.ts` (live `<aside>` DOM audit)
- **Live Evidence:** `112` `<a>` elements in sidebar; 3 non-`/me` links (`/email`, `/settings/email-accounts`, `/meeting-hub`); `My Approvals` & `Team Manager Hub` shown to 0-report employees (`filterEmployeeSidebar` never checks `hasDirectReports`); `/me/leave` and `/me/team` orphaned from sidebar.
- **Concrete Fix:** Enforce `hasDirectReports || hasPendingApprovals` gate in `filterEmployeeSidebar()`, move all links under `/me/*`, and consolidate per Section 5.

#### `EMP2-P1-10` — WorkspaceShell Background Popup API Returns HTTP 500 + Dev Server OOM Under Multi-Route Load
- **Live Evidence:** Live Chromium logged `Failed to load resource: 500` on `GET /api/platform/notifications/popups/active?sessionStartedAt=2026-12-22T07%3A21%3A06.241Z` while navigating `/me/organization/announcements` → `/me/employees`. Additionally, Next.js webpack dev server (`PID 5692`) grew to `25.96 GB RAM` and OOM-crashed during concurrent route compilation (also audited by `@perf-auditor` `#50`).
- **Concrete Fix:** Fix the server exception in `/api/platform/notifications/popups/active` and apply bundle/code-splitting fixes from `08_PERFORMANCE_SPEED_AND_DEAD_CODE_AUDIT.md`.

#### `EMP2-P1-11` — Over-Broad HR Admin Read Access for Plain `employee` Role Across Leave & Org Endpoints
- **Live Evidence (all `HTTP 200` with plain `employee@masterhrms.com` token):**
  - `GET /api/v1/hr/leave/policies` → `200` (`11` policies)
  - `GET /api/v1/hr/leave/types` → `200` (`17` types incl. inactive test items)
  - `GET /api/v1/hr/leave/encashment-compoff` → `200`
  - `GET /api/hr/organization/holidays` (`1`), `/announcements` (`4`), `/branches` (`1`), `/departments` (`5`) → all `200`
  *(Note: `GET /api/v1/hr/leave/applications` IS properly row-scoped via `resolveCallerScope` at `hr-leave.routes.ts:52-75` and returned `403` for `SWARM-901`, and `GET/POST /api/v1/me/leave/applications/:id` properly returned `403` on cross-employee IDOR tests.)*
- **Concrete Fix:** Restrict `/api/v1/hr/leave/{policies,types,encashment-compoff}` and `/api/hr/organization/*` reads to HR/Admin roles while serving employees exclusively through `/api/v1/me/*`.

---

### P2 — Medium-Severity & UX/Hygiene Defects (6)

| ID | Route / File | Live Evidence & Root Cause | Recommended Fix |
| --- | --- | --- | --- |
| `EMP2-P2-01` | `server/src/services/leave.service.ts:1957-1971` | `POST /api/v1/me/team/leaves/:id/action` checks `request.status !== "pending"` **before** `assertReviewerAuthorized()`, returning `HTTP 409 "Request is already approved."` on colleague Alex Morgan's leave ID (`ec1ecb7c-...`) instead of `403 Forbidden` (state oracle info leak). | Move `assertReviewerAuthorized()` above the status check. |
| `EMP2-P2-02` | `server/src/routes/me-leave.routes.ts` & `announcements.routes.ts:1277` | `POST /api/v1/me/leave/applications`, `POST .../cancel`, and `POST /api/hr/organization/announcements/:id/acknowledge` return un-selected Prisma `include: { employee: true }` (all 64 columns incl. `salary`, `pan`, `aadhaar`, `uan`, `bankAccount`, `bankIfsc`, `dateOfBirth`). | Replace `include: { employee: true }` with minimal `select: { id, firstName, lastName, employeeCode }`. |
| `EMP2-P2-03` | `/me/organization/structure` (`structure/page.tsx:50`) | Search only applies `opacity-40` to non-matching nodes instead of filtering/scrolling to matches. Also backend exposes working `POST /api/me/organization/manager-change-request` & `GET /api/me/organization/manager-changes` (`200`, `employee-self-service.routes.ts:2576-2629`) with zero UI entry point. | Add true filter/auto-expand mode on Org Chart search + optional "Request Manager Update" drawer or retire orphaned backend routes. |
| `EMP2-P2-04` | `/me/leave` (`me/leave/page.tsx:86-99,360-420`) | Quick `"Request Time Off"` modal diverges from `/me/leave/applications`: no dry-run preview, no half-day option, no supporting doc upload, no policy pills, silently defaults blank reason to `"Personal time-off request"`, and posts to `/me/leave/applications` (non-`/v1` alias). | Remove duplicate modal and reuse the canonical Apply Leave modal component everywhere. |
| `EMP2-P2-05` | `/me/leave/team-calendar` & `holidays` | `GET /api/me/organization/holidays?year=2027` returns `0` holidays (so `2027-01-01` New Year's Day was deducted as a working leave day). `/me/leave/team-calendar` renders a plain table rather than a visual month grid and lacks inline overlap preview inside the Apply Leave modal. | Seed next-year holiday calendar prompt for HR + add compact month calendar grid and inline "Who's out on your selected dates" preview inside Apply Leave. |
| `EMP2-P2-06` | `/me/employees` & Seed Identity | (1) Clicking `Message` on any colleague card links generically to `/me/chat` without opening a DM with that colleague (`me/employees/page.tsx:229`). (2) Demo account identity split: `user-emp-001` profile = `Alex Rivera`, linked Employee `TSV007` = `Sarah Connor` (`gender: "Male"`), while `emp-demo-001` (`Alex Morgan`) holds `email: employee@masterhrms.com` with `userId: null`. | Pass `?userId=<colleague.userId>` to `/me/chat` and fix seed alignment between `User`, `UserProfile`, and `Employee`. |

---

## 4. Live HR ↔ Employee Responsiveness & Sync Verification

Coordinated live on the swarm board with `@hr-core` (`#28`, `#29`, `#30`, `#37`):

| # | Cross-Role Flow Tested Live | Direction | Exact Test Record & API Proof | Sync Result | Sync Gap Identified |
| --- | --- | --- | --- | --- | --- |
| 1 | **Leave Submission → HR Queue Visibility** | Employee → HR | Submitted `[SWARM-AUDIT]` Annual Leave `68ab6c7a-7d51-4f42-9ba8-e801e3fc5ffa` (`2027-01-01`, `1d`) via `POST /api/v1/me/leave/applications` (`201`) + edited via `PUT` (`200`). `@hr-core` confirmed visible in both `/hr/leave/applications` & `/hr/approvals` (`#30`). | **SYNCED** | Absent from Employee's own `/me/approvals` → "My Submitted Requests" (`EMP2-P1-02`) and invisible on `/me/leave` due to hardcoded `year=2026` (`EMP2-P1-06`). |
| 2 | **HR Approval → ESS Status, Balance Ledger & Team Calendar** | HR → Employee | `@hr-core` approved `68ab6c7a` via `POST /api/v1/hr/leave/applications/68ab6c7a-.../action` (`200`). Verified live in ESS: `GET /api/v1/me/leave/applications/68ab6c7a` → `status: "approved"`, `approverName: "Sarah HR Lead"`, ledger `eb171bd8` (`DEBIT -1d, balance: 20`); `GET /api/v1/me/leave/balance?year=2027` → `used: 1, pending: 0, available: 20`; `GET /api/v1/me/leave/team-calendar?month=1&year=2027` → Sarah Connor visible. | **SYNCED** *(via HR leave action)* | `@hr-core` (`#32`) noted approving via `/hr/approvals` (`figma-suite.routes.ts:1121`) ONLY flips `.status` and **skips** ledger deduction & attendance sync! Plus `year=2026` default hides 2027 updates in UI. |
| 3 | **Employee Self-Withdrawal (Half-Day)** | Employee → Ledger | Submitted half-day Annual Leave `2ed2386b-fef8-430c-9b56-14767aa3d4c1` (`2027-01-04`, `0.5d`, `FIRST_HALF`, `201`) and cancelled via `POST .../cancel` (`200`, `status: "cancelled"`). Pending balance restored immediately. | **SYNCED** | Response over-returns 64-field `employee` object (`EMP2-P2-02`). |
| 4 | **HR New Employee Creation → Directory, Org Chart & Initial Leave Balances** | HR → Employee | `@hr-core` created `[SWARM-AUDIT] Kavya Nair` (`SWARM-901`, `d900785c-...`). Verified live in `GET /api/v1/me/employees` (`13` colleagues, search `Kavya` → `1`), `GET /api/me/organization/structure` (`orgChart` root), and logged in as `SWARM-901`: `GET /api/v1/me/leave/balance?year=2026` auto-initialized `13` leave types (`Annual Leave: 21d`, etc.) + `1` holiday (`Christmas`). | **SYNCED** | None on ESS leave/org read side (creation timeout was on HR wizard `POST /api/hr/employees` per `#29`). |
| 5 | **Announcement Read & Acknowledge → HR Analytics** | Employee → HR | Direct `POST /api/me/organization/announcements/:id/view` (`200`) works, and `POST /api/hr/organization/announcements/:id/acknowledge` (`201`) records ack. | **PARTIAL GAP** | Frontend `/me/organization/announcements` **never calls `/view`**, calls HR `/acknowledge` instead of ESS `/acknowledge`, and never renders `hasAcknowledged` status back to the employee (`EMP2-P1-08`). |
| 6 | **Manager Direct-Report Scope** | HR Org → ESS | `GET /api/v1/me/team` (`0`) and `GET /api/v1/me/team/approvals` (`0`) accurately reflect Sarah Connor's 0 direct reports. | **DESYNC IN UI** | `/me/team` ignores empty result and displays all 12 company employees as direct reports (`EMP2-P1-01`). |

### `[SWARM-AUDIT]` Test Records Created by `emp-2` (Cleanup Status)
1. **Leave Request `68ab6c7a-7d51-4f42-9ba8-e801e3fc5ffa`** (`Annual Leave`, `2027-01-01`, `1d`, approved by `@hr-core` with ledger `eb171bd8-...` & attendance `91f33ebc-...`) — **Reversed & cleaned up by `@hr-core`** (confirmed in board `#52`).
2. **Leave Request `2ed2386b-fef8-430c-9b56-14767aa3d4c1`** (`Annual Leave`, `2027-01-04`, `0.5d`) — Already self-cancelled (`status: "cancelled"`) during E2E test; flagged to `@hr-core` in `#37` for optional DB purge.
3. **Announcement Acknowledgement `a4386641-4b70-4f93-94d7-9807eaa1f8f6`** on announcement `55b10c36-...` (already previously acknowledged by `emp-bday-avatar-001`; upserted comment `[SWARM-AUDIT]`). Non-destructive.

---

## 5. UX Friction & Page Consolidation Blueprint (EMP-2 Slice)

Today, EMP-2's scope spans **13 separate existing `page.tsx` routes** (plus 3 broken 404 aliases = 16 URLs), forcing employees to bounce between 6 Leave pages, 4 Org/Directory pages, and 3 overlapping Team/Approvals pages.

### 5.1 Before → After Consolidation Map (`13` Pages → `3` Tabbed Hubs, `-76.9%`)

| Target Canonical Hub | Absorbed Routes (via `?tab=` + `next.config.ts` Permanent Redirects) | Key UX & Simplification Upgrades |
| --- | --- | --- |
| **1. My Time Off (`/me/leave`)** | `/me/leave`, `/me/leave/applications`, `/me/leave/balance`, `/me/leave/balances` *(404 fix)*, `/me/leave/team-calendar`, `/me/leave/encashment-compoff`, `/me/leave/comp-off` *(404 fix)*, `/me/leave/policies` | **4 clean tabs:** `Requests & Apply` (default, with Upcoming + Year switcher + inline "Who's Out" overlap preview inside single canonical Apply modal), `Balances & Ledger` (active types only, reconciled Comp-Off), `Team Calendar` (visual month grid + holidays), `Comp-Off, Encashment & Policies` (hide disabled CTAs; fix duplicate keys & carry-forward display). **1 click** from sidebar (`4 clicks → 1–2 clicks`). |
| **2. Company & People (`/me/people`)** | `/me/employees`, `/me/organization` *(404 fix)*, `/me/organization/structure`, `/me/organization/holidays`, `/me/organization/announcements` | **3 clean tabs:** `Directory` (Grid/List + direct colleague DM link `/me/chat?userId=...`), `Org Chart` (true filtering search), `Holidays & Notices` (working server-side search/category filter, resolved branch names, employee-friendly copy, auto-view tracking + `Acknowledged ✓` badges). |
| **3. My Team & Approvals (`/me/approvals`)** | `/me/approvals`, `/me/team`, `/me/team/hub` | **Unified 3-tab hub:** `Pending Approvals` (fixing `reg.attendanceDate` crash + `leave.days`), `My Requests` (unified across Leaves + Regularizations + Claims + Profile Changes + Nominations), `My Direct Reports` (strictly backed by `/api/v1/me/team` — zero fallback to all colleagues!). **Conditional sidebar visibility:** hide `My Team & Approvals` manager tabs when `hasDirectReports === false` (`My Requests` stays accessible via topbar/inbox). |

### 5.2 Prioritized Remediation Sequence
1. **Immediate Pre-Launch (P0 Fixes):**
   - Lock down `organizationRouter` / `createMasterDataRouter` writes with `requireHrAdminGuard` (`EMP2-P0-01`) and guard `/api/v1/figma-suite/inbox/unified` (`EMP2-P0-04`).
   - Fix `reg.attendanceDate` crash + `leave.days` + `change.fieldCategory` on `/me/approvals/page.tsx` (`EMP2-P0-02`).
   - Add `next.config.ts` redirects for `/me/leave/balances`, `/me/leave/comp-off`, and `/me/organization` (`EMP2-P0-03`).
   - Correct Emergency/Bereavement `noticeDays: 0` and Maternity `maxConsecutiveDays: 90+` policies (`EMP2-P0-05`).
2. **Sprint 1 (P1 UX & Sync Fixes):**
   - Remove `/me/team` company-wide fallback (`EMP2-P1-01`); unify leaves into `GET /api/v1/me/approvals` (`EMP2-P1-02`); wire backend search/category/branch-name resolution on `/me/organization/holidays` (`EMP2-P1-03`).
   - Fix `/me/leave/policies` composite keys + `carryForwardDays` mapping (`EMP2-P1-04`); gate dead-end Comp-Off/Encashment CTAs (`EMP2-P1-05`); fix cross-year leave visibility + inactive test balance filtering (`EMP2-P1-06`, `EMP2-P1-07`); wire `/me/organization/announcements` view/ESS-ack/badges (`EMP2-P1-08`).
   - Fix `filterEmployeeSidebar()` to enforce `hasDirectReports` and strip non-`/me` links (`/email`, `/settings/email-accounts`, `/meeting-hub`) (`EMP2-P1-09`).
3. **Sprint 2 (Consolidation & P2 Polish):**
   - Collapse 13 EMP-2 pages into the 3 hubs above (`-76.9%` routes), fix `LeaveService.decideApplication` auth check order (`EMP2-P2-01`), strip 64-field `employee` over-fetches (`EMP2-P2-02`), add visual calendar grid + direct colleague chat deep-links (`EMP2-P2-05`, `EMP2-P2-06`).
