# EMP-1 Production Readiness Audit — Employee Portal Onboarding, Profile, Attendance & Shifts (`/me/*`)

**Audit Date:** 2026-12-22  
**Auditor:** `emp-1` (Employee Portal E2E Swarm Pool)  
**Target Workspace:** `default-tenant` (`tenant-default-001` — TSV GLOBAL SOLUTIONS PVT LTD)  
**Endpoints Audited:** CMS `http://default-tenant.localhost:3000` | API `http://localhost:4000` (`X-App-Host: default-tenant.localhost:3000`)  
**Personas Tested Live:**
1. Standard Seed Employee: `employee@masterhrms.com` / `admin123` (`user-emp-001` / Profile `"Alex Rivera"` → mapped to Employee `emp-bday-avatar-001` / `TSV007` `"Sarah Connor"`)
2. Live New-Hire Provisioned by `@hr-core` (#29): `swarm.audit.901@masterhrms.com` / `SwarmAudit@901` (`userId: 508e58f2-7ec6-4efa-89e0-434aa0e7b1e5` → Employee `d900785c-c0e4-431a-95c9-3b99887c100e` / `SWARM-901` `"[SWARM-AUDIT] Kavya Nair"`)
3. Cross-Role HR Sync Corroboration: `hr@masterhrms.com` + live coordination with `@hr-core` (#29, #31, #32)

> **Environment / Runtime Note:** Isolated headless Playwright Chromium (`node_modules/playwright`) successfully logged in as `employee@masterhrms.com` and captured live desktop renders, DOM chrome audits, HTTP statuses, API/console logs, and screenshots on `/login`, `/me/dashboard` (including post-restart full hydrated render `spot_me_dashboard.png` + live 112-link sidebar DOM capture), `/me/profile`, `/me/settings`, `/me/attendance`, `/me/attendance/matrix` (`404` otter screenshot `desktop_me_attendance_matrix.png`), `/me/attendance/records`, and `/me/attendance/wfh` (before initial PID `5692` OOM-exited at **26,612.8 MB RAM**, and post-restart cold compiles hit `47.2s` on `/me/dashboard` and `39.5s` on `/me/attendance/wfh`). The Express API server (PID `2072`, port `4000`, `375.9 MB` RAM) remained healthy throughout, enabling 100% live E2E API, CRUD, RBAC, validation, `SWARM-901` onboarding/punch, and HR ↔ Employee sync execution across all 22 routes, paired with exact source-level component/layout/mobile-CSS inspection of every modal, tab, button, and sidebar/topbar link.

---

## Executive Summary & Go-Live Verdict

**Verdict: NO-GO (Production Blocked)** — The Employee Portal Attendance, Onboarding, Profile & Shifts slice has **8 P0 Release Blockers** (including a **critical RBAC privilege escalation leaking all 13 employees' unmasked salaries, bank accounts, IFSC, and UAN to any standard employee**), **8 P1 High Defects**, and **6 P2 Medium UX/Consolidation Defects**.

| Metric | Result |
| --- | --- |
| **Total Routes Audited** | **22 routes** (`13` explicit brief routes + `9` additional EMP-1 filesystem/sidebar routes) |
| **Route Verdict Breakdown** | `4` PASS · `9` PARTIAL (functional with P1/P2 defects) · `6` FAIL (P0 broken flow/security/data defect) · `3` 404 NOT FOUND |
| **P0 — Release Blockers** | **8** (`1` mass PII/salary RBAC bypass, `1` onboarding IDOR, `1` 0-row WFH filter bug, `1` broken Settings change-password, `1` dashboard 0d leave KPI bug, `1` split-brain identity, `1` split-brain punch/silent checkout overwrite, `1` 3 missing/404 routes) |
| **P1 — High Defects** | **8** (UTC `Z` +5h30m regularization shift, shift-swap self-incoming bug, daily-report write-only black hole + `/me/todo` pollution, Retail POS `403` tab in `/me/settings`, `0 shifts` empty-state mismatch, hardcoded fallback policy hiding real HR policy, Mumbai geofence + synthetic selfie/GPS fallback + `/tenant/addon` leak, raw JSON dump in `/me/profile` banner + gender case mismatch) |
| **P2 — Medium Defects** | **6** (4-way Profile/Account/Settings split, duplicate WFH & 3x Regularization surfaces, missing employee delete/cancel actions, broken topbar 2FA link loop, sidebar bloat/non-`/me` leak/orphaned `/me/attendance` hub, systemic 44px tap-target & 16px input-font violations) |
| **Consolidation Opportunity** | Collapse **16 fragmented EMP-1 pages** → **4 clean tabbed hubs** (`My Home`, `My Time & Attendance`, `My Onboarding`, `My Account & Preferences`) — **-75% page count** and **-65% clicks**. |

---

## 1. Route-by-Route Pass/Fail Matrix (22 Routes)

### 1A. Explicit Brief Routes (13 Routes)

| # | Route | Source File | Live Status | Key API Endpoints Probed | Verdict | Primary Defects / Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `/me/dashboard` | `CMS/src/app/(workspace)/me/dashboard/page.tsx` (`983L`) | Browser `200` (`2,851ms`, still on `LOADING WORKSPACE...` at 2.8s); API `200` (`1,773ms`) | `GET /api/me/dashboard` (`200`), `GET /api/me/dashboard/masterhrms-widgets` (`200`), `POST /api/me/attendance/check-in` (`200`/`400`), `POST /api/me/attendance/check-out` (`200`) | **FAIL (P0)** | **P0-4:** Leave KPI & Bento `MyLeavePulseWidget` always show **`0d`** (`remainingDays`/`takenDays` vs API `remaining: 364`, `taken: 10`). **P0-5:** Header shows `"Alex Rivera"` while card shows `"Sarah Connor"`. **P0-6:** Reports `not_checked_in` (`on_leave`) while `/api/v1/me/attendance/status` reports `isCheckedIn: true` (26h stale punch). Zero onboarding widget for new hire `SWARM-901`. |
| 2 | `/me/profile` | `CMS/src/app/(workspace)/me/profile/page.tsx` → `my-profile-view.tsx` (`906L`) | Browser `200` (`4,348ms`); API `200` (`798ms`) | `GET /api/me/profile` (`200`), `PUT /api/me/profile`, `POST /api/me/profile/change-requests` (`201`), `POST /api/auth/change-password/request-otp`, `POST /api/auth/change-password` | **PARTIAL (P1)** | **P1-8:** Pending change request banner (`L399`) dumps raw unquoted JSON `{category:emergency_contact,changes:{...}}`; `Edit Contact` Gender `<Select>` fails to match `"Male"` vs `"male"` (`L261,807`). **P2-4:** Topbar `"Security & 2FA"` links here, but page has **zero TOTP 2FA setup UI**. |
| 3 | `/me/settings` | `CMS/src/app/(workspace)/me/settings/page.tsx` (`983L`) | Browser `200` (`14,419ms`!); API `200` (`306ms`), `GET /api/sales/registers` **`403`** | `GET/PUT /api/v1/settings/user/user` (`200`), `POST /api/auth/change-password` (**`400`**), `GET /api/stores/mine` (`200`), `GET /api/sales/registers` (**`403`**) | **FAIL (P0)** | **P0-3:** Change Password form (`L250-264`) lacks Email OTP UI and **always fails `HTTP 400`**. **P1-4:** `"This Device"` tab leaks Retail POS `ThisDeviceTillSettingsCard` firing `403` on `/api/sales/registers`. `"Set Up 2FA"` links outside `/me/*` to `/profile` (`L861`). Slowest route in Playwright crawl (`14.4s`). *(Best Rule 1/Rule 2 `min-h-11` / `text-base` compliance in slice.)* |
| 4 | `/me/attendance` | `CMS/src/app/(workspace)/me/attendance/page.tsx` (`869L`) | Browser `200` (`5,499ms`); API `200` | `GET /api/me/dashboard` (`200`), `GET /api/v1/me/attendance/records` (`200`), `GET/POST /api/v1/me/attendance/regularizations` (`200`/`201`), `GET/POST /api/v1/figma-suite/me/break/*` (`200`) | **PARTIAL (P1)** | **P1-1:** Request Correction modal (`L287-288`) appends UTC `Z` to local times (`09:30` IST → `15:00` IST). **P2-5:** Best attendance hub in the codebase (Log + Calendar + Corrections + Break Timer + Tools), yet **omitted from `employee-sidebar.ts` and Topbar Quick Search**! No withdraw button on Correction Requests tab. |
| 5 | `/me/attendance/matrix` | *(Does not exist)* | Browser **`404`** (`2,863ms`, `1` console error, `1` failed request; captured `desktop_me_attendance_matrix.png`) | None (`HTTP 404`) | **404 (P0)** | **P0-7:** Branded otter 404 page (`"Uh-oh! This page is lost"`). No Next.js redirect in `CMS/next.config.ts` to `/me/attendance?tab=calendar` or `/me/attendance/records`. |
| 6 | `/me/attendance/records` | `CMS/src/app/(workspace)/me/attendance/records/page.tsx` → `attendance-employee/page.tsx` (`608L`) | Browser `200` (`7,456ms`); API `200` (`608ms`) | `GET /api/attendance?month=2026-12` (`200`, 17 rows), `GET/POST /api/v1/me/regularizations` (`200`), `POST /api/v1/me/regularizations/:id/withdraw` (`200`), `POST /api/v1/me/attendance/check-in` | **PARTIAL (P1)** | Uses legacy `/api/attendance` & `/api/v1/me/regularizations` (diverging from `/me/attendance` and `/me/attendance/regularizations`!). Only page with working `Withdraw` button (`200 OK`), and omits UTC `Z` bug, **but** duplicates punch card + regularization table + modal from `/me/attendance` and `/me/attendance/regularizations`. `Regularize` / `Withdraw` buttons are `h-6` (`24px`, fails 44px Rule 1). |
| 7 | `/me/attendance/regularizations` | `CMS/src/app/(workspace)/me/attendance/regularizations/page.tsx` (`236L`) | API `200` (`520ms`), `POST` `201` | `GET/POST /api/v1/me/attendance/regularizations` (`200`/`201`) | **PARTIAL (P1)** | **P1-1:** Appends `Z` (`L53-54`), saving `"09:30"` as `09:30:00.000Z` which displays as **`03:00 PM IST`** and `"18:30"` as **`12:00 AM IST`**. **P2-3:** Zero `Withdraw` / `Cancel` button in UI (unlike `/me/attendance/records`). Duplicates `/me/attendance` Requests tab. |
| 8 | `/me/attendance/overtime` | *(Does not exist)* | **`404`** (No `page.tsx`, no redirect in `CMS/next.config.ts`) | None (`HTTP 404`) | **404 (P0)** | **P0-7:** Missing route — Employee Overtime actually lives at `/me/attendance/requests` (Tab 1). No redirect exists in `next.config.ts`. |
| 9 | `/me/attendance/wfh` | `CMS/src/app/(workspace)/me/attendance/wfh/page.tsx` (`391L`) | API `GET /api/wfh` `200` (`1` row), `POST /api/wfh` `201` | `GET /api/wfh` (`200`), `POST /api/wfh` (`201`) | **FAIL (P0)** | **P0-2 (Critical UI Failure):** Submitting WFH returns `201` and toast succeeds, **but table stays 100% EMPTY (`0 Pending`, `0 applications`)** because `GET /api/wfh` omits `employee.email` (`hrm-extensions.routes.ts:346-352`) while frontend filters against `profile.id` (`user-emp-001` ≠ `emp-bday-avatar-001`)! Also duplicates `/me/attendance/requests` WFH tab and has no cancel/delete UI button. |
| 10 | `/me/attendance/shifts` | `CMS/src/app/(workspace)/me/attendance/shifts/page.tsx` → re-exports `hr/attendance/shifts/page.tsx` (`881L`) | API `GET /api/v1/me/attendance/shifts` `200` (`{rosters:[], swaps:[]}`); `GET /api/shifts/roster` **`200` PII LEAK** | `GET /api/v1/me/attendance/shifts` (`200`), plus leaked `GET /api/shifts/roster` (`200`), `POST /api/shifts` (**`400` RBAC bypass!**) | **FAIL (P0)** | **P0-1 (Security):** `shifts.routes.ts` RBAC bypass leaks all 13 employees' salaries/bank/UAN via `GET /api/shifts/roster` and permits employees to bypass `requireShiftAdmin`. **P1-5:** UI shows **`0 shifts` + `"Click 'Add Shift' to define work schedules"`** (hidden HR button!) even though Dashboard/Status assign `"General Shift (09:30–18:30)"`. HR admin header copy leaked. |
| 11 | `/me/attendance/shift-swaps` | `CMS/src/app/(workspace)/me/attendance/shift-swaps/page.tsx` (`547L`) | API `GET /api/shifts/swaps` `200`, `POST` `201`, `PUT peer-action` **`200` (RBAC bypass!)**, `DELETE` **`404`** | `GET/POST /api/shifts/swaps` (`200`/`201`), `PUT /api/shifts/swaps/:id/peer-action` (**`200` on self!**), `GET /api/me/employees?limit=100` (`200`) | **FAIL (P0)** | **P0-1 + P1-2:** Fallback `L85-86` shows the employee's **own outgoing swap inside `"Incoming Cover Requests"`** with `Accept`/`Decline` buttons — and due to P0-1 (`hr-rbac.middleware.ts:74`), clicking Accept/Decline on your OWN swap **returns `200 OK`** instead of `403`! Also **no `DELETE /api/shifts/swaps/:id`** (`404`) so employees cannot withdraw pending swaps. |
| 12 | `/me/attendance/smart` | `CMS/src/app/(workspace)/me/attendance/smart/page.tsx` (`430L`) | API `GET /api/me/smart-attendance/my-status` `200` (`1,655ms`) | `GET /api/me/smart-attendance/my-status` (`200`), `POST /api/me/smart-attendance/punch`, `enroll-face`, `offline-sync`, `field-visits/check-in` | **PARTIAL (P1)** | **P1-7:** Branch `TSV Global Solutions ` has `latitude: null, longitude: null` → silently falls back to Mumbai sandbox coords (`19.076, 72.8777`) when GPS declined (`L92-97`) and synthetic token `face-baseline:${id}\|live` when webcam fails (`L111,129`). Add-on locked CTA (`L241`) routes employees to `/tenant/addon` (Tenant Admin page → Access Denied!). |
| 13 | `/me/timesheets` | *(Does not exist)* | **`404`** (No `page.tsx`, no redirect in `CMS/next.config.ts`) | None (`HTTP 404`) | **404 (P0)** | **P0-7:** Actual route is `/me/attendance/timesheet` (singular). `CMS/src/lib/routes.ts:217` maps `timesheets: "/me/attendance/timesheet"`, but direct navigation to `/me/timesheets` 404s without a redirect. |

### 1B. Additional EMP-1 Filesystem & Sidebar Routes (9 Routes)

| # | Route | Source File | Live Status | Key API Endpoints Probed | Verdict | Primary Defects / Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 14 | `/me` | `CMS/src/app/(workspace)/me/page.tsx` (`7L`) | Re-exports `/me/dashboard` | Same as `/me/dashboard` | **PARTIAL (P0-4)** | Exact alias of `/me/dashboard` (inherits P0-4 0d leave KPI bug & P0-5 identity split). |
| 15 | `/me/account` | `CMS/src/app/(workspace)/me/account/page.tsx` (`7L`) | Re-exports `/me/profile` | Same as `/me/profile` | **PARTIAL (P2)** | **P2-1:** 100% duplicate of `/me/profile`, yet listed immediately below `"My Profile Card"` as `"My Profile & Account"` in `employee-sidebar.ts:283-284`. |
| 16 | `/me/profile/change-requests` | `CMS/src/app/(workspace)/me/profile/change-requests/page.tsx` (`932L`) | API `GET` `200`, `POST` `201`, `DELETE` `200`; HR sync `200` | `GET/POST/PUT/DELETE /api/v1/me/profile/change-requests` (`200`/`201`) | **PASS** | Clean governance workflow: supports drafts, compound changes, proof media, cancel (`200 OK`), and live HR sync (`GET /api/v1/hr/requests/profile-changes` sees it immediately). Minor UX: 5 category keys differ slightly from `/me/profile` quick modal (`banking` vs `bank`), and buttons are `size="sm"` (`36px < 44px`). |
| 17 | `/me/permissions` | `CMS/src/app/(workspace)/me/permissions/page.tsx` (`124L`) | Static browser Permissions API UI | Browser `navigator.permissions` / `mediaDevices` / `geolocation` | **PASS** | Clean honest UI clearly marking mobile-only capabilities (`gallery`, `biometrics`) as unsupported on web. Minor: `Allow`/`Retry` buttons use `size="xs"` (`< 44px`). |
| 18 | `/me/recruitment/onboarding` | `CMS/src/app/(workspace)/me/recruitment/onboarding/page.tsx` (`119L`) | API `GET` `200`, `PUT` `200` (tested on `SWARM-901` & buddy Sarah Connor) | `GET /api/me/recruitment/onboarding` (`200`), `PUT /api/hr/recruitment/candidate-onboarding/:id/tasks/:taskId` (`200`) | **FAIL (P0)** | **P0-8 (Security IDOR + Broken New-Hire UX):** (1) `PUT /api/hr/recruitment/candidate-onboarding/:id/tasks/:taskId` (`hr-recruitment.routes.ts:28,2967`) allows ANY employee to mark ANY task `verified` with zero buddy/candidate ownership check and zero document upload check. (2) Page title/copy is exclusively **"My Onboarding & Buddy Responsibilities — for incoming new team members"** with **no document upload widget** for a new hire like `SWARM-901`! (3) Employee creation via HR does NOT auto-create onboarding tasks (`@hr-core` #29). |
| 19 | `/me/attendance/requests` | `CMS/src/app/(workspace)/me/attendance/requests/page.tsx` (`334L`) | API `GET` `200`, `POST` `201` (Overtime + WFH both verified) | `GET/POST /api/v1/me/attendance/requests` (`200`/`201`) | **PASS** | Functional Overtime & WFH submission and list display (correctly displays Sarah's `[SWARM-AUDIT]` WFH unlike `/me/attendance/wfh`!), and syncs to HR `/api/overtime` & `/api/wfh`. **Gaps:** No Cancel/Delete UI button (even though `DELETE /api/overtime/:id` & `DELETE /api/wfh/:id` return `200`), and duplicates `/me/attendance/wfh`. |
| 20 | `/me/attendance/daily-report` | `CMS/src/app/(workspace)/me/attendance/daily-report/page.tsx` (`422L`) | API `GET` `200`, `POST` `201` | `GET /api/attendance/my-daily-reports` (`200`), `POST /api/attendance/daily-report` (`201`) | **FAIL (P1)** | **P1-3:** Saves reports into `prisma.workspaceTodo` (`tag: "daily_report"`), **polluting `/me/todo`** (`GET /api/todos` verified live!) while being **100% invisible to HR** (`/hr/attendance/daily-report` only queries `Attendance` punches!). Hardcodes `Approval Rate: 100%` (`L138`) & `Standard Hours: 8.0 hrs` (`L124`), displays `Alex Rivera` (`L159`), and has no edit/delete button. |
| 21 | `/me/attendance/timesheet` | `CMS/src/app/(workspace)/me/attendance/timesheet/page.tsx` (`314L`) | API `GET` `200`, `POST` `201`, `DELETE` **`404`** | `GET/POST /api/v1/me/attendance/timesheets` (`200`/`201`), `GET /api/projects/workspace` | **PASS** | Clean table, project dropdown, and live sync to HR `GET /api/v1/hr/attendance/timesheets` (`hrSeesTs: true`). **Gaps:** Missing from HR `/hr/approvals` unified inbox (`@hr-core` #32); no employee delete/edit endpoint (`DELETE /api/v1/me/attendance/timesheets/:id -> 404`); no CSV/Excel export despite importing `ExcelIcon`. |
| 22 | `/me/attendance/policies` | `CMS/src/app/(workspace)/me/attendance/policies/page.tsx` → re-exports `hr/attendance/policies/page.tsx` (`869L`) | API `GET /api/v1/me/attendance/policies` `200` (synthetic fallback!) | `GET /api/v1/me/attendance/policies` (`200`) | **PARTIAL (P1)** | **P1-6:** Returns hardcoded fallback `{ name: "Standard Corporate Policy", graceMinutes: 15, halfDayHours: 4, fullDayHours: 8 }` instead of tenant's real HR policy `"DEMO"` (`graceMinutes: 10`), and UI fills missing `overtimeRatePerHour` with hardcoded **`₹150.00/hr`**. Re-exported HR header copy (`"Manage attendance rules..."`), `h-7 w-7` (`28px`) View button. |

---

## 2. Exact Broken / Stopped Flows & Defect Ledger (With Live Evidence)

### P0 — Release Blockers (Must Fix Before Go-Live)

#### P0-1: Critical RBAC Privilege Escalation & Mass PII/Payroll Leak in Shifts Router
- **Severity:** `P0-Blocker` (Security / Data Privacy)
- **Routes / Endpoints:**
  - `GET /api/shifts/roster` → **`HTTP 200`** (called as `employee@masterhrms.com`, `roles: ["employee"]`)
  - `POST /api/shifts` (with `{ name: "" }`) → **`HTTP 400 VALIDATION_FAILED`** instead of **`HTTP 403`** (proving `requireShiftAdmin` middleware was bypassed!)
  - `PUT /api/shifts/swaps/a1dab4e5-2a20-4f3d-b212-13252c858bf8/peer-action` (requester declining own outgoing swap) → **`HTTP 200 OK: "Shift swap declined."`** instead of **`HTTP 403`**
- **Root Cause (Exact Files & Lines):**
  1. `server/src/routes/shifts.routes.ts:12`: `const SHIFT_ADMIN_PERMS = ["hrm.shifts", "hrm.attendance", "shifts.manage"];`
  2. `server/src/middleware/hr-rbac.middleware.ts:74`: `perms.some((p) => normalized.some((token) => matchesPermissionCode(token, [p]) || p.startsWith(token)))`
  3. Standard `Employee` role carries self-service permissions `"hrm.attendance.view"` and `"hrm.attendance.create"` (verified via `GET /api/auth/me`). Because `"hrm.attendance.view".startsWith("hrm.attendance") === true`, **`isHrOrAdminUser()` returns `true` for EVERY standard employee!**
- **Live Impact Proven:**
  - `GET /api/shifts/roster` returned **all 13 tenant employees' full unmasked Prisma `Employee` records**, including **5 employees with sensitive payroll/statutory fields exposed**: e.g., `TSV001 Alex Morgan` (`salary: "85000"`, `bankName: "ICICI Bank"`, `bankAccount: "6383408443"`, `bankIfsc: "ICIC0000009"`, `uan: "123456789102"`, `esiNumber: "XXXXXX4455"`, `phone: "+91 9345062811"`, `dateOfBirth: "1990-01-01"`).
  - Any regular employee can create/edit/delete tenant shift definitions (`POST/PUT/DELETE /api/shifts`), rewrite any employee's roster (`POST /api/shifts/roster/assign`), accept their own shift swaps as the target peer (`PUT /api/shifts/swaps/:id/peer-action`), and **self-approve their own shift swaps as Manager** (`PUT /api/shifts/swaps/:id/approve`)!
- **Fix:** Replace coarse prefix `"hrm.attendance"` in `SHIFT_ADMIN_PERMS` with explicit write/manage codes (`"hrm.shifts.manage"`, `"hrm.attendance.manage"`), disallow `.startsWith()` prefix matching on read/create self-service tokens in `hr-rbac.middleware.ts:74`, and add explicit Prisma `select` allowlist on `GET /api/shifts/roster` (never return `salary`, `bankAccount`, `pan`, `aadhaar`, `uan`, `esiNumber`).

#### P0-2: `/me/attendance/wfh` Displays 0 Records Even Immediately After Submitting a WFH Request
- **Severity:** `P0-Blocker` (Broken Core ESS Flow)
- **Route / Endpoints:** `/me/attendance/wfh` | `POST /api/wfh` (`201`) → `GET /api/wfh` (`200`, `data.length = 1`)
- **Step Where Flow Stops:** Employee opens `/me/attendance/wfh`, clicks `Apply for WFH`, submits `[SWARM-AUDIT]` request → receives `201 Created` (`id: b3aa818b-d6bf-46ae-8ed9-d28de0dd7fa2`) and success toast → query invalidates and fetches `GET /api/wfh` (`1` row returned) → **UI renders `Showing 0 of 0 applications` and `"No work from home applications found"`!**
- **Root Cause (Exact Files & Lines):**
  - `server/src/routes/hrm-extensions.routes.ts:346-352`: `GET /api/wfh` selects `employee: { id, firstName, lastName, employeeCode, position, department }` — **`email` is NOT selected** (`firstRowEmployeeKeys: ["id","firstName","lastName","employeeCode","position","department"]`).
  - `CMS/src/app/(workspace)/me/attendance/wfh/page.tsx:69-75`: Frontend filters `allRecords` using `profile?.id` (`"user-emp-001"` — the **User ID**, not `Employee.id` `"emp-bday-avatar-001"`) or `r.employee?.email === profile?.email` (`undefined === "employee@masterhrms.com"` → `false`). Result: **`frontendFilterMatchedCount: 0`**.
- **Fix:** Remove client-side filtering (or fetch from `/api/v1/me/attendance/requests` which is already server-scoped to `employeeId`), and collapse `/me/attendance/wfh` into `/me/attendance/requests` (or unified `/me/attendance?tab=requests`).

#### P0-3: `/me/settings?tab=security` Change Password Form Always Fails (`HTTP 400`)
- **Severity:** `P0-Blocker` (Broken Account Security Flow)
- **Route / Endpoint:** `/me/settings?tab=security` | `POST /api/auth/change-password` → **`HTTP 400`**
- **Error Evidence:**
  - Live probe payload `{ currentPassword, newPassword }` (exact payload sent by `CMS/src/app/(workspace)/me/settings/page.tsx:251-254`) returned:
    ```json
    HTTP 400: { "error": "A valid 6-digit confirmation OTP from your email is required." }
    ```
- **Root Cause:** `me/settings/page.tsx:762-842` renders Current Password + New Password + Confirm Password + `"Update Password"` button with **zero Email OTP request button or OTP input**, whereas the backend strictly requires `otp` (and `/me/profile?tab=security` implements the OTP flow). Furthermore, `"Set Up 2FA"` (`me/settings/page.tsx:861`) navigates out of the Employee Portal to `/profile`.
- **Fix:** Unify Password + 2FA + Connected Accounts into a single canonical Security tab under `/me/profile?tab=security` (or `/me/settings?tab=security`) using one shared component with Email OTP + TOTP 2FA QR setup.

#### P0-4: `/me/dashboard` Leave KPI & Bento Pulse Widget Permanently Show `0d` Remaining / `0d` Used
- **Severity:** `P0-Blocker` (Corrupted Dashboard Data)
- **Route / Endpoint:** `/me/dashboard` & `/me` | `GET /api/me/dashboard` (`200 OK`)
- **Exact Evidence:**
  - Live `GET /api/me/dashboard` returns:
    `"leaveSummary": { "totalLeaves": 374, "taken": 10, "absent": 0, "pendingRequests": 0, "workedDays": 13, "lossOfPay": 10, "remaining": 364 }`
  - `CMS/src/app/(workspace)/me/dashboard/page.tsx:364-366` reads wrong property names:
    ```ts
    const pendingLeaves = Number(dashData?.metrics?.pendingLeavesCount || 0);
    const remainingLeaves = Number(leaveSummary?.remainingDays ?? leaveSummary?.availableDays ?? 0);
    const totalTakenLeaves = Number(leaveSummary?.takenDays ?? leaveSummary?.usedDays ?? 0);
    ```
  - Result: Both `HzKpiCard("Remaining Leave")` (`L542`) AND `<MeMasterHrmsWidgetsDeck>` → `<MyLeavePulseWidget>` (`me-widgets-deck.tsx:160`) always render **`0d` / `0 days left` / `Used: 0d`**, and the Pending Leaves Alert Banner (`L404`) can never render!
- **Fix:** Read `leaveSummary?.remaining ?? leaveSummary?.remainingDays ?? 0`, `leaveSummary?.taken ?? leaveSummary?.takenDays ?? 0`, and `leaveSummary?.pendingRequests ?? dashData?.metrics?.pendingLeavesCount ?? 0`.

#### P0-5: Split-Brain Employee Identity (`Alex Rivera` vs `Sarah Connor` + Unlinked `Alex Morgan`)
- **Severity:** `P0-Blocker` (Data Integrity / UX Confusion)
- **Routes / Endpoints:** `GET /api/auth/me` vs `GET /api/me/dashboard` & `GET /api/me/profile`
- **Live Evidence:**
  - `GET /api/auth/me` returns `id: "user-emp-001"`, `email: "employee@masterhrms.com"`, `profile.fullName: "Alex Rivera"`, `avatarUrl: "...seed=alex-rivera"`.
  - `GET /api/me/profile` & `GET /api/me/dashboard` resolve `Employee` by `userId = "user-emp-001"` → **`emp-bday-avatar-001` (`TSV007`, `"Sarah Connor"`, `email: "sarah.connor@masterhrms.com"`)**, displaying Alex Rivera's male avatar next to Sarah Connor's name!
  - Meanwhile, orphan `emp-demo-001` (`TSV001`, `"Alex Morgan"`, `email: "employee@masterhrms.com"`) has `userId: null`.
- **Downstream Breakage:** Topbar/Daily Report/Settings display `"Alex Rivera"` (`employee@masterhrms.com`) while Dashboard/Profile/Attendance save under `"Sarah Connor"` (`sarah.connor@masterhrms.com`); breaks client-side email/ID matchers on `/me/attendance/wfh` and `/me/attendance/shift-swaps`.
- **Fix:** Enforce 1:1 `UserProfile` ↔ `Employee` sync on update/seed and resolve `employeeId` cleanly inside `/api/auth/me` (`me.employeeId`).

#### P0-6: Split-Brain Punch Status (`dashboard` vs `status`) & Silent Duplicate Check-Out Overwrite
- **Severity:** `P0-Blocker` (Attendance & Payroll Accuracy)
- **Routes / Endpoints:**
  - `GET /api/me/dashboard` vs `GET /api/v1/me/attendance/status`
  - `POST /api/me/attendance/check-out` (`200 OK` on already checked-out employee!)
- **Live Evidence:**
  1. **Contradictory Punch State (Sarah Connor):** On `2026-12-22`, `GET /api/me/dashboard` returned `attendanceToday: { status: "on_leave", checkIn: null, checkOut: null, punctualityStatus: "not_checked_in" }`, while `GET /api/v1/me/attendance/status` returned `{ isCheckedIn: true, checkInTime: "2026-12-21T05:05:16.868Z", checkOutTime: null, elapsedSeconds: 93621 (26h!), status: "late", timerColor: "red" }` because `/status` (`me-attendance.routes.ts:62-88`) falls back to yesterday's unclosed punch while `/dashboard` does not.
  2. **Silent Check-Out Overwrite (`SWARM-901` Kavya Nair):** Kavya had already checked in (`07:09:35Z`) and checked out (`07:09:37Z`). Calling `POST /api/me/attendance/check-in` properly returned `400: "Already checked in for today."`, **but calling `POST /api/me/attendance/check-out` a second time returned `200 OK` and silently overwrote `checkOut` from `07:09:37Z` → `07:10:09Z` (`hours: 0.01`)!**
- **Root Cause:** `server/src/services/attendance.service.ts:569-599` checks yesterday if `existing.checkOut` is set, and when yesterday has no open punch, falls through without rejecting `"Already checked out for today"`.
- **Fix:** Reject duplicate `check_out` with `HTTP 400 ("Already checked out for today")` when `existing.checkOut` is non-null (unless explicit multi-punch mode is enabled), and unify `/me/dashboard` and `/v1/me/attendance/status` on one shared `AttendanceService.getTodayStatus()` helper (including auto-closing stale >18h punches).

#### P0-7: Three Expected Employee Attendance/Timesheet URLs Return HTTP 404 (No Redirects)
- **Severity:** `P0-Blocker` (Broken Navigation / Deep Links)
- **Routes Tested:**
  - `/me/attendance/matrix` → **`HTTP 404`** (live Playwright screenshot `desktop_me_attendance_matrix.png`: branded otter 404 page; `1` console error + `1` failed request)
  - `/me/attendance/overtime` → **`HTTP 404`** (no `page.tsx`, no redirect; overtime lives inside `/me/attendance/requests`)
  - `/me/timesheets` → **`HTTP 404`** (no `page.tsx`, no redirect; actual route is `/me/attendance/timesheet`)
- **Fix:** Add permanent `next.config.ts` redirects: `/me/attendance/matrix` → `/me/attendance?tab=calendar`, `/me/attendance/overtime` → `/me/attendance/requests?tab=overtime`, `/me/timesheets` → `/me/attendance/timesheet`.

#### P0-8: Onboarding Task Completion IDOR & Missing New-Hire Self-Onboarding Flow
- **Severity:** `P0-Blocker` (Security IDOR + Broken Onboarding Journey)
- **Route / Endpoint:** `/me/recruitment/onboarding` | `PUT /api/hr/recruitment/candidate-onboarding/:id/tasks/:taskId` (`200 OK`)
- **Live Evidence (`SWARM-901` + Buddy Sarah Connor):**
  - `server/src/routes/hr-recruitment.routes.ts:28` allowlists `PUT /^\/candidate-onboarding\/[^/]+\/tasks\/[^/]+\/?$/i` for **all employees** under `allowSelfService`.
  - `hr-recruitment.routes.ts:2967-2984` updates `candidateOnboardingTask` directly by `req.params.taskId` with **ZERO check that the caller is the assigned `buddyId`, `hrOwnerId`, or `candidate`**, and **ZERO validation that `documentUrl` is uploaded for mandatory documentation tasks**!
  - On `/me/recruitment/onboarding`, new hire `SWARM-901` (`Kavya Nair`) sees her mandatory task `"[SWARM-AUDIT] Upload Signed Offer & Bank Proof"`, **but the page title is `"My Onboarding & Buddy Responsibilities — for incoming new team members"` and has NO file upload control** — only a `"Mark Done"` button that directly sets `status: "verified"`!
  - Verified with `@hr-core` (#29): creating a new employee via HR does **not** auto-create onboarding records (`CandidateOnboarding` only exists under Recruitment).
- **Fix:** Enforce caller ownership (`buddyId`, `hrOwnerId`, or `candidate.email === user.email`) and tenant scoping in `PUT .../tasks/:taskId`; disallow new hires from self-setting `status: "verified"` (allow `"submitted"` with required `documentUrl` upload, reserving `"verified"` for HR/Buddy); build a dedicated New-Hire Self-Onboarding checklist view surfaced directly on `/me/dashboard` for joiners within their first 30 days.

---

### P1 — High Severity Defects

| ID | Route / Component | Live Evidence & Root Cause | Fix Recommendation |
| --- | --- | --- | --- |
| **P1-1** | `/me/attendance/regularizations` (`L53-54`) & `/me/attendance` (`L287-288`) | **UTC `Z` Timezone Shift (+5h30m IST):** Frontend constructs `new Date(\`${attendanceDate}T${proposedIn}:00Z\`).toISOString()`. Submitting `09:30`–`18:30` saves `09:30:00.000Z`–`18:30:00.000Z` (verified live on `075a357b-...`), which `toLocaleTimeString()` renders as **`03:00 PM – 12:00 AM` IST**! Meanwhile `/me/attendance/records` (`attendance-employee/page.tsx:148`) omits `Z` — producing inconsistent timestamps across pages. | Build local/tenant-timezone ISO timestamps without hardcoded `Z` (using workspace timezone `Asia/Kolkata`) via one shared regularization modal component. |
| **P1-2** | `/me/attendance/shift-swaps` (`L85-86`) & `shifts.routes.ts` | **Own Outgoing Swap Appears as Incoming Cover Request + No Delete:** When `incomingRequests.length === 0`, fallback `swapRequests.filter(s => s.status === "pending_peer")` puts Sarah's own outgoing swap (`a1dab4e5-...`, `481e92c8-...`) into **"Incoming Cover Requests"** with `Accept`/`Decline` buttons (which execute due to P0-1!). Also `DELETE /api/shifts/swaps/:id` returns **`404`**, so pending swaps cannot be withdrawn. | Remove fallback lines `85-86`, match using authoritative `employeeId` (not `profile.id`), and add `DELETE /api/shifts/swaps/:id` for requester cancellation while `status === "pending_peer"`. |
| **P1-3** | `/me/attendance/daily-report` (`L124,138,159`) & `attendance.routes.ts:1053-1135` | **Write-Only Black Hole + `/me/todo` Pollution:** `POST /api/attendance/daily-report` stores daily work reports as `prisma.workspaceTodo` rows (`tag: "daily_report"`). Verified live: `3f5c4be1-3a92-4330-9d7f-33a0f3ff49fc` **appeared inside `GET /api/todos` (`/me/todo`) as a raw JSON string** while **completely invisible** on HR `GET /api/attendance/daily-report?date=2026-12-18` (`hasSwarm=false`, corroborated by `@hr-core` #32). UI also hardcodes `Approval Rate: 100%` (`L138`) & `Standard Hours: 8.0 hrs` (`L124`). | Migrate to a real `DailyWorkReport` table (or merge into Timesheet entries), exclude `daily_report` from `/api/todos`, expose HR/Manager review UI, and compute KPIs from real DB rows. |
| **P1-4** | `/me/settings?tab=device` (`L365-398`) → `retail-settings-panels.tsx:312-342` | **Retail POS Cash-Register Tab Leaked into Employee Preferences + `403` Error:** Unconditionally renders `<ThisDeviceTillSettingsCard />` (POS Store/Terminal/80mm Receipt Paper) inside Employee `/me/settings`, triggering **`GET /api/sales/registers -> 403 Forbidden`** for both Sarah Connor and `SWARM-901`. | Gate the `"This Device"` tab behind POS/Retail module entitlement + cashier permission (`pos.registers.view`). |
| **P1-5** | `/me/attendance/shifts` → `hr/attendance/shifts/page.tsx:100-115,433-436` | **`0 Shifts` Empty State With Hidden HR Button Instruction:** `GET /api/v1/me/attendance/shifts` returns `{ rosters: [], swaps: [] }` for both Sarah Connor and `SWARM-901`. UI renders `Total Shifts: 0` + **`No shifts configured — Click "Add Shift" to define work schedules`** (even though `"Add Shift"` is hidden for employees, and Dashboard assigns `"General Shift 09:30–18:30"`!). | Return the employee's default/active shift schedule alongside `rosters`, render a clean employee-specific weekly shift calendar, and strip HR template management copy. |
| **P1-6** | `/me/attendance/policies` → `hr/attendance/policies/page.tsx:96-108,464-480` | **Stale Synthetic Policy Hides Real HR Policy:** `GET /api/v1/me/attendance/policies` returns hardcoded fallback `{ name: "Standard Corporate Policy", graceMinutes: 15, halfDayHours: 4, fullDayHours: 8 }` because tenant's real HR policy `"DEMO"` (`graceMinutes: 10`) has `isDefault: false, branchId: null, departmentId: null`. UI then injects hardcoded **`₹150.00/hr`** overtime rate (`L476`) instead of the actual policy! | Fix `me-attendance.routes.ts:352` to fall back to the active tenant policy (`orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }]`), return `overtimeRatePerHour`/`workingDays`/`regularizationLimit`, and remove hardcoded UI `150` fallback. |
| **P1-7** | `/me/attendance/smart` (`L91-133,241`) & `attendance.service.ts:544-545` | **Hardcoded Mumbai Geofence + Synthetic Selfie/GPS Bypass + `/tenant/addon` Leak:** Branch `"TSV Global Solutions "` (Chennai) has `latitude: null, longitude: null` → `attendance.service.ts:544-545` defaults to Mumbai `(19.076, 72.8777)`, flagging Chennai punches as `~1,034 km Geo-Warning`. On `/me/attendance/smart`, declining webcam/GPS silently fabricates `face-baseline:${id}\|live` & sandbox coords (`19.076, 72.8777`) enabling fake punches; if addon is locked, `"Open Marketplace"` (`L241`) sends employees to `/tenant/addon` (403 Admin route!). | Require valid branch coordinates before enabling geofence enforcement; never fabricate selfie tokens/coords in production builds; replace `/tenant/addon` CTA with `"Contact your HR/Workspace Admin"`. |
| **P1-8** | `/me/profile` (`my-profile-view.tsx:261,399,807`) | **Raw JSON Banner + Gender Dropdown Case Mismatch:** `pendingChangeRequests` banner (`L399`) renders `req.newValueJson?.replace(/"/g, "")`, dumping raw `{category:emergency_contact,changes:{emergencyContactName:[SWARM-AUDIT] Jane Connor,...}}` to employees. Also `profile.gender` is `"Male"` while `<SelectItem>` values are lowercase `"male"/"female"/"other"`, leaving the Gender select blank on edit. | Parse `newValueJson` cleanly to human-readable `field: value` pills (or link to `/me/profile/change-requests`), and normalize `gender.toLowerCase()` when initializing the edit dialog. |

---

### P2 — Medium Severity Defects (UX, Consolidation & Accessibility)

1. **P2-1 — 4-Way Profile / Account / Security Route Fragmentation:** Employees face 4 competing pages: `/me/profile` (`"My Profile Card"`), `/me/account` (`"My Profile & Account"` — 100% duplicate re-export listed right next to it in `employee-sidebar.ts:283-284`), `/me/settings` (`"My Preferences"` — broken password form), and `/profile` (root non-`/me` route — the ONLY place TOTP 2FA setup actually works!).
2. **P2-2 — Fragmented & Competing Attendance Sub-Pages (10 Sidebar Links + 1 Orphaned Hub):**
   - WFH exists in **2 places** (`/me/attendance/wfh` broken vs `/me/attendance/requests` working).
   - Regularizations exist in **3 places** (`/me/attendance` Requests tab, `/me/attendance/records`, `/me/attendance/regularizations`) calling **2 different endpoints** (`/api/v1/me/attendance/regularizations` vs `/api/v1/me/regularizations`).
   - Web Check-In/Out exists in **4 places** (`/me/dashboard`, `/me/attendance`, `/me/attendance/records`, `/me/attendance/smart`).
3. **P2-3 — Missing Employee Cancel/Withdraw Actions Across Attendance:**
   - Overtime (`DELETE /api/overtime/:id -> 200`) & WFH (`DELETE /api/wfh/:id -> 200`) support deletion in backend, **but have NO Cancel/Delete button in UI**.
   - Regularization Withdraw (`POST /api/v1/me/regularizations/:id/withdraw -> 200`) exists ONLY on `/me/attendance/records`, missing from `/me/attendance/regularizations` and `/me/attendance`.
   - Timesheets (`DELETE /api/v1/me/attendance/timesheets/:id -> 404`) and Shift Swaps (`DELETE /api/shifts/swaps/:id -> 404`) have **no employee cancel endpoint at all**.
4. **P2-4 — Broken Topbar 2FA Navigation & Search Leaks (`WorkspaceShell.tsx:161-238,1762-1790`):**
   - Topbar User Dropdown `"2FA Status: ○ Setup Required"` and `"Security & 2FA"` link to `/me/profile` (opening `overview` tab, NOT `security`, and `/me/profile` has no 2FA setup!).
   - Global Search (`EMPLOYEE_SELF_SERVICE_SEARCH_ITEMS`) includes non-`/me` links `/profile` and `/settings/email-accounts`, omits `/me/attendance` and `/me/attendance/requests`, and lists 3 separate profile/settings destinations.
5. **P2-5 — Employee Sidebar Bloat, Non-`/me` Leak & Rule 5 Violations (`employee-sidebar.ts`):**
   - **87 sidebar links** across 6 sections; **`Overview` (9 items)**, **`My Attendance` (10 items)**, **`My Career Journey` (9 items)**, and **`My Pay & Tax` (8 items)** all violate Rule 5 (Group Lists Over 7 Items).
   - Non-`/me/*` link leak: `Meeting Hub` → `/meeting-hub` (`L246`).
   - Orphaned hub: `/me/attendance` (`869L`) is completely missing from `employee-sidebar.ts`.
   - Unscoped / Admin-oriented items visible to ICs with 0 reports: `Team Manager Hub` (`/me/team/hub`), `Asset Valuation` (`/me/assets/depreciations`), `Equipment Catalog` (`/me/assets/types`), `Appraisal Cycles` (`/me/performance/cycles`), `Performance Rubrics` (`/me/performance/indicators`).
6. **P2-6 — Systemic Tap-Target (<44px) & Input Typography (<16px) Violations:**
   - Across 15 of 16 EMP-1 pages (all except `/me/settings`), primary buttons use `h-8` (`32px`) / `h-9` (`36px`), table actions use `h-6` (`24px`, e.g. `attendance-employee/page.tsx:446,522`) and `h-7 w-7` (`28px`, e.g. `policies/page.tsx:425`), and form inputs/selects use `text-xs` (`12px`) / `h-9` (`36px`), violating MasterHRMS Permanent UI/UX Rules #1 (`44px` tap targets) and #2 (`16px` body/inputs to prevent mobile iOS auto-zoom).

---

## 3. HR ↔ Employee Bidirectional Sync Matrix (Live Tested with `@hr-core`)

| # | Workflow / Record | Employee Side Action & Live ID | HR Side Reflection (Verified Live + `@hr-core` #29/#32) | Sync Status & Exact Disconnect |
| --- | --- | --- | --- | --- |
| 1 | **New Hire Provisioning** (`SWARM-901` Kavya Nair) | Login `200`, `/me/dashboard` & `/me/profile` render `SWARM-901`, `Sales & Marketing / QA Automation Lead` | Created by `@hr-core` via legacy `POST /api/employees` (`201`) because primary `POST /api/hr/employees` timed out (`HTTP 400`, Prisma 5s tx limit) | **PARTIAL** — Profile syncs cleanly, **but HR creation does NOT auto-trigger onboarding, default shift roster, or Welcome checklist**. |
| 2 | **Onboarding & Buddy Task** (`6530b4e9-51bb-44e1-b32e-8f47b2eb620e`) | Visible in `GET /api/me/recruitment/onboarding` for BOTH Kavya & Buddy Sarah Connor; Sarah marked `verified` (`200 OK`) | Manually wired by `@hr-core` under Recruitment `CandidateOnboarding` (`997a33cb-...`); HR Document `47b1b37e-...` visible in `/me/documents` (`employeeId: null`) | **BROKEN UX + IDOR (P0-8)** — No new-hire file upload UI, Buddy-only copy, and unguarded `PUT .../tasks/:taskId` lets any employee self-verify without uploading proof. |
| 3 | **Web Check-In / Break / Check-Out** (`68f6f9aa-521e-4ac7-986a-edf67a6551bc`) | `SWARM-901` punch + break (`200`), duplicate check-in blocked (`400`), **2nd check-out silently overwrote `07:09:37Z → 07:10:09Z`** | Immediately visible on HR `GET /api/attendance?month=2026-12` (`status: "late"`, `hours: "0.01"`) | **PARTIAL (P0-6)** — Real-time sync works, but duplicate check-out overwrites timestamp, `/dashboard` vs `/status` disagree on overnight punches, and Chennai branch triggers Mumbai geofence warning. |
| 4 | **Attendance Regularization** (`075a357b-4181-4995-b306-d4724cf71c50`) | Submitted via `POST /api/v1/me/attendance/regularizations` (`201`); visible on both `/me/attendance/regularizations` and `/me/attendance/records` | Visible on HR `GET /api/v1/hr/attendance/regularizations` AND `/hr/approvals` (`figma-suite/inbox/unified`) | **BROKEN APPROVAL + TZ BUG (P1-1)** — Frontend UTC `Z` shifts `09:30 → 15:00 IST`; AND approving via `/hr/approvals` (`figma-suite.routes.ts:1121-1155`) ONLY flips `.status` without updating the `Attendance` punch record (`@hr-core` #32)! |
| 5 | **Work From Home (WFH)** (`32679835-8870-49d9-a0b7-95eb92e15a7a`) | Submitted via `POST /api/wfh` (`201`); visible on `/me/attendance/requests` WFH tab, **0 rows on `/me/attendance/wfh`!** | Visible on HR `GET /api/wfh`, **MISSING from `/hr/approvals` unified inbox** (`@hr-core` #32) | **FAIL (P0-2)** — Employee's dedicated WFH page hides their own submission, and HR Approvals Center misses WFH requests entirely. |
| 6 | **Overtime Request** (`cf34cbc7-d0e1-4b5d-b533-78a75f782ded`) | Submitted via `POST /api/v1/me/attendance/requests` (`type: "OVERTIME"`, `201`) | Visible on HR `GET /api/overtime` AND `/hr/approvals` | **PASS (Minor P2-3)** — Syncs cleanly to HR; lacks employee Cancel UI button despite working `DELETE /api/overtime/:id`. |
| 7 | **Shift Swap** (`481e92c8-d38d-45c8-b898-308c1000caca` → `SWARM-901`) | Submitted via `POST /api/shifts/swaps` (`201`); **erroneously appears in requester's own Incoming tab** | Visible on HR `GET /api/shifts/swaps` AND `/hr/approvals` | **FAIL (P0-1, P1-2)** — Requester can self-accept/decline (`200 OK` RBAC bypass!), approving via `/hr/approvals` skips actual `ShiftRoster` swap (`@hr-core` #32), and `DELETE` is `404`. |
| 8 | **Timesheet Entry** (`e347f430-e52f-409e-987c-e511a305e371`) | Submitted via `POST /api/v1/me/attendance/timesheets` (`201`) | Visible on HR `GET /api/v1/hr/attendance/timesheets`, **MISSING from `/hr/approvals`** (`@hr-core` #32) | **PARTIAL** — Syncs to dedicated HR Timesheets page, but omitted from HR Approvals Center and lacks employee edit/delete (`404`). |
| 9 | **Daily Work Report** (`3f5c4be1-3a92-4330-9d7f-33a0f3ff49fc`) | Submitted via `POST /api/attendance/daily-report` (`201`); visible on `/me/attendance/daily-report` **AND leaked into `/me/todo`!** | **COMPLETELY INVISIBLE** on HR `GET /api/attendance/daily-report` (`hasSwarm: false`, `@hr-core` #32) | **BROKEN HANDOFF (P1-3)** — Stored in `WorkspaceTodo`, never read by HR, hardcoded `100% Approval Rate`. |
| 10 | **Profile Change Request** (`16cbd508-9f2d-4b52-94b4-a2ba8cb37d96`) | Submitted via `POST /api/me/profile/change-requests` (`201`, both payload shapes work!); **raw JSON shown in `/me/profile` banner** | Immediately visible on HR `GET /api/v1/hr/requests/profile-changes` AND `/hr/approvals` | **PARTIAL (P1-8)** — Backend HR sync & cancel (`200`) work cleanly; `/me/profile` banner formatting needs JSON parsing. |

---

## 4. Sidebar, Topbar & Mobile/Desktop UX Compliance Audit

| Audit Dimension | Findings & Specific Violations |
| --- | --- |
| **Sidebar Cleanliness** | **FAIL (P2-5):** Live Playwright DOM audit on `/me/dashboard` measured **112 rendered `<a>` elements** in `<aside>` (`87` manifest links in `employee-sidebar.ts` + nested common apps). Confirmed **live non-`/me/*` leaks** in rendered Employee sidebar: `Email Accounts` → `/settings/email-accounts`, `Mail Inbox` → `/email`, plus `Meeting Hub` → `/meeting-hub` (`employee-sidebar.ts:246`). Confirmed live `hasDuplicateAccount: true` (both `/me/profile` and `/me/account` rendered) and `hasAttendanceRoot: false` (869-line `/me/attendance` hub omitted). Collapsed icon rail stacks 18 unlabeled icons with zero section dividers. Four menu groups exceed 7 items (violating Rule 5). |
| **Topbar UX & Squint Test** | **FAIL (P0-5, P2-4):** Visually verified in `spot_me_dashboard.png`: (1) Dashboard flashes **`Good Afternoon, Alex`** + **`AR` avatar** + `employee@masterhrms.com` (from `UserProfile`) before `/api/me/dashboard` resolves `"Sarah Connor"` (`sarah.connor@masterhrms.com`); (2) An **empty rounded ghost outline box** renders next to the sidebar collapse icon on the top-left of `<header>`; (3) **Von Restorff / Squint Test Failure:** **4 competing bright orange CTAs** fight for attention simultaneously (`Apply Leave`, `Punch In`, `Overview & Attendance` active tab, and floating `Support` pill); (4) Topbar User Dropdown `"2FA Status: Setup Required"` & `"Security & 2FA"` link to `/me/profile` (no 2FA UI, opens Overview tab); Global Search leaks `/profile` and `/settings/email-accounts`. |
| **Desktop & Mobile Responsiveness** | **PARTIAL (P2-6):** Pages use responsive `grid-cols-1 md:grid-cols-2 lg:grid-cols-12` and `overflow-x-auto` tables, **except**: (1) `/me/attendance` Calendar grid (`grid-cols-7 gap-2`, `L532`) squeezes 7 day cells with status pills into `~48px` columns on `390px` mobile; (2) `h-6`/`h-7`/`h-8`/`h-9` buttons across Dashboard, Profile, Attendance, Regularizations, WFH, Shifts, Policies, and Daily Report fail the **44px minimum tap target** (Rule 1); (3) `text-xs` (`12px`) inputs/selects/textareas across every Attendance & Profile modal fail **16px minimum input font size** (Rule 2), triggering iOS Safari zoom on focus. Only `/me/settings` consistently complies with Rules 1 & 2 (`min-h-11`, `text-base`). |
| **Loading Feedback (Rule 4)** | **PARTIAL:** Playwright live capture on `/me/dashboard` at `2,851ms` showed only a full-screen centered `LOADING WORKSPACE...` spinner instead of progressive shell/skeleton hydration; `/me/settings` took `14,419ms` on cold load. |

---

## 5. UX Friction & Simplification Blueprint (EMP-1 Slice: 16 Pages → 4 Hubs)

Today, completing routine daily attendance, profile, and onboarding tasks forces an employee to hunt across **16 separate pages** (`10` Attendance sub-pages + `4` Profile/Account/Settings pages + `1` Buddy Onboarding page + `1` Dashboard).

### Before → After Consolidation Map (Zero Broken Bookmarks via `next.config.ts` Redirects)

| Target Hub (4 Clean Hubs) | Tabs Inside Hub | Absorbed Legacy Pages (`16 → 4`, **-75%**) | Key UX & Touchpoint Wins |
| --- | --- | --- | --- |
| **1. `/me/dashboard`** *(My Home)* | Single scannable home (Clock-In/Out Hero + **New-Hire Onboarding Checklist Banner** for `<30d` joiners + Fixed Leave/Hours KPIs + Team Out + Announcements) | `/me`, `/me/dashboard` | Fixes `0d` leave bug, unifies `dashboard`/`status` punch engine, adds 1-click Break toggle directly next to Punch Out, and surfaces unfinished onboarding steps via Zeigarnik progress bar (Rule 10). |
| **2. `/me/attendance`** *(My Time & Attendance)* | `Today & Log` · `Calendar` · `Requests (Regularize / WFH / OT)` · `Shifts & Swaps` · `Timesheet` · `Policy & Smart Punch` | `/me/attendance`, `/records`, `/regularizations`, `/requests`, `/wfh`, `/shifts`, `/shift-swaps`, `/smart`, `/timesheet`, `/daily-report`, `/policies` *(+ redirects for `/matrix`, `/overtime`, `/timesheets`)* | Replaces **10 sidebar links** with **1 canonical hub** wired into `employee-sidebar.ts`! Unifies 1 Punch widget, 1 Regularization modal (fixed IST timezone + Withdraw), 1 Requests table (WFH + OT + Reg with Cancel), merges Daily Report into Timesheet with real HR visibility, and shows real assigned Shift + real HR Policy. |
| **3. `/me/onboarding`** *(My Onboarding)* | `My Checklist (New Hire)` · `Documents & Sign-Off` · `Buddy Tasks` *(shown only if assigned as buddy)* | `/me/recruitment/onboarding` | Auto-provisioned on HR hire; gives new hires real drag-and-drop document upload + Step X of N progress bar (Rule 10), keeping buddy verification cleanly separated and RBAC-scoped. |
| **4. `/me/account`** *(My Profile & Preferences)* | `Profile & Job` · `Change Requests` · `Security (Password OTP + 2FA + SSO)` · `Preferences & Notifications` · `Permissions` | `/me/profile`, `/me/account`, `/me/profile/change-requests`, `/me/settings`, `/me/permissions`, `/profile` *(for ESS)* | Eliminates 4-way split & duplicate sidebar links, removes Retail POS `This Device` till tab for non-POS employees, fixes Change Password (single OTP-enabled form) and 2FA TOTP setup in-place inside `/me/*`, and applies `/me/settings`'s `44px`/`16px` accessibility baseline across all tabs. |

---

## 6. `[SWARM-AUDIT]` Test Data & Cleanup Ledger

All non-destructive `[SWARM-AUDIT]` test submissions created by `emp-1` for Sarah Connor (`emp-bday-avatar-001`) were verified for HR sync and cleaned up where endpoints exist:

| Record Type | Created ID | Cleanup Action & Live HTTP Result |
| --- | --- | --- |
| Profile Change Request (Shape A) | `3bc46cc5-f536-441f-9d8c-26b3c04763a7` | `DELETE /api/me/profile/change-requests/:id` → **`200 OK` (Cancelled)** |
| Profile Change Request (Shape B) | `7c543e05-88b2-4791-abb2-d1ae233ee36c` | `DELETE /api/me/profile/change-requests/:id` → **`200 OK` (Cancelled)** |
| Profile Change Request (HR Sync) | `16cbd508-9f2d-4b52-94b4-a2ba8cb37d96` | `DELETE /api/me/profile/change-requests/:id` → **`200 OK` (Cancelled)** |
| WFH Request (Filter Bug Test) | `b3aa818b-d6bf-46ae-8ed9-d28de0dd7fa2` | `DELETE /api/wfh/:id` → **`200 OK` (Deleted)** |
| WFH Request (HR Sync) | `32679835-8870-49d9-a0b7-95eb92e15a7a` | `DELETE /api/wfh/:id` → **`200 OK` (Deleted)** |
| Regularization (Phase 2) | `a9301bb1-d331-479b-a674-2594b7e6c19d` | `POST /api/v1/me/regularizations/:id/withdraw` → **`200 OK` (Withdrawn)** |
| Regularization (HR Sync) | `075a357b-4181-4995-b306-d4724cf71c50` | `POST /api/v1/me/regularizations/:id/withdraw` → **`200 OK` (Withdrawn)** |
| Overtime Request (Phase 2) | `8bd37042-25ba-4863-a8bc-f9ced62e29c2` | `DELETE /api/overtime/:id` → **`200 OK` (Deleted)** |
| Overtime Request (HR Sync) | `cf34cbc7-d0e1-4b5d-b533-78a75f782ded` | `DELETE /api/overtime/:id` → **`200 OK` (Deleted)** |
| Timesheet Entry (Phase 2) | `0c0b3721-6188-42b6-9ac2-71ae10692cc5` | `DELETE /api/v1/me/attendance/timesheets/:id` (`404`) → HR `DELETE /api/timesheets/:id` → **`200 OK` (Deleted)** |
| Timesheet Entry (HR Sync) | `e347f430-e52f-409e-987c-e511a305e371` | HR `DELETE /api/timesheets/:id` → **`200 OK` (Deleted)** |
| Daily Work Report (`WorkspaceTodo`) | `3f5c4be1-3a92-4330-9d7f-33a0f3ff49fc` | `DELETE /api/todos/:id` → **`200 OK` (Deleted)** |
| Shift Swap (Phase 2 — Self-Declined) | `a1dab4e5-2a20-4f3d-b212-13252c858bf8` | **CLEANUP BLOCKED (Defect P1-2):** `DELETE /api/shifts/swaps/:id` → **`404 Not Found`** (status left `rejected`) |
| Shift Swap (HR Sync → `SWARM-901`) | `481e92c8-d38d-45c8-b898-308c1000caca` | **CLEANUP BLOCKED (Defect P1-2):** `DELETE /api/shifts/swaps/:id` → **`404 Not Found`** (flagged to `@hr-core` prior to `SWARM-901` teardown) |
| `SWARM-901` (`Kavya Nair`) | `d900785c-c0e4-431a-95c9-3b99887c100e` | Owned by `@hr-core` (confirmed ready for teardown after EMP-1 & EMP-2 verification) |
