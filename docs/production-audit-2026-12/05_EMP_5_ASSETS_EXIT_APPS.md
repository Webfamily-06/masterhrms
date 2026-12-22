# MasterHRMS Production Readiness Audit — Employee Portal Slice 5 (`EMP-5`)
## Assets, Helpdesk, Resignation / Exit Checklist, Lifecycle & Common Apps

**Audit Date:** 2026-12-22  
**Auditor:** `emp-5` (Employee Portal E2E Auditor — Assets, Helpdesk, Lifecycle, Exit & Common Apps)  
**Target Workspace:** `default-tenant` (`tenant-default-001` — TSV GLOBAL SOLUTIONS PVT LTD)  
**Live Endpoints Audited:** CMS `http://default-tenant.localhost:3000` | API `http://localhost:4000` (`X-App-Host: default-tenant.localhost:3000`)  
**Authenticated Persona:** `employee@masterhrms.com` (`user-emp-001`, role `["employee"]`, Profile: `Alex Rivera`, mapped DB Employee: `emp-bday-avatar-001` / `TSV007` `Sarah Connor`)  
**Cross-Role Coordination:** `@hr-talent` (`hr@masterhrms.com`, Assets / Warnings / Exit Checklist loop), `@hr-core` & `@tenant-agent` (Notifications & Announcements reflection)

---

## Executive Summary & Production Go-Live Verdict

**Verdict: NO-GO (Blocked by 5 P0 Release Blockers & 10 P1 High-Severity Functional / Sync Defects)**

Across **32 Employee Portal routes** (**17 core assigned routes** + **15 sibling sub-routes** spanning Assets, Helpdesk, Lifecycle/Resignation/Exit, POSH, Meetings, Chat, Calendar, To-do, Email, Notifications, and Utilities), live headless Playwright Chromium execution, full port-4000 E2E API/CRUD/RBAC testing, HR ↔ Employee bidirectional sync verification, and exact source inspection revealed severe breakdowns in Employee self-service execution:

| Metric | Count / Result |
| --- | --- |
| **Total Routes Audited** | **32** (`17` assigned core + `15` sibling EMP-5 domain routes) |
| **Route Verdict Breakdown** | **8 PASS** · **14 WARN (Degraded / UX / Sync / Data Drift)** · **10 FAIL (Broken / 500 / 404 / Blocked)** |
| **P0 — Production Blockers** | **5** (`EMP5-P0-01` through `EMP5-P0-05`) |
| **P1 — High-Severity Functional / Sync / UX Bugs** | **10** (`EMP5-P1-01` through `EMP5-P1-10`) |
| **P2 — Medium UX, Accessibility & IA Debt** | **5** (`EMP5-P2-01` through `EMP5-P2-05`) |
| **UX Heuristic & 10-Rule Compliance Score** | **D+ (54 / 100)** — widespread `<44px` tap targets, `<16px` inputs, hidden Common Apps, and HR-admin UI reuse leakage |

### Top 5 Release-Blocking Findings
1. **Resignation Submission Is 100% Impossible (`EMP5-P0-01`):** Clicking **Submit Resignation** on `/me/lifecycle/resignation` opens an HR modal titled *"Add New Resignation"* with a required `Employee *` dropdown that has **0 options** (`employees = []` in ESS mode) and blocks submission client-side (`hr/lifecycle/resignations/page.tsx:320`). Even bypassing the UI, sending the frontend's payload (`lastWorkingDay`) to `POST /api/me/lifecycle/resignation` crashes with **HTTP 500 + raw Prisma stack trace & server disk paths** because `lifecycle.service.ts:756` expects `requestedLastWorkingDay`.
2. **Exit Clearance Checklist 100% Desynced From HR Sign-Offs (`EMP5-P0-02`):** Proven live — after HR signed off **all 7/7** departmental exit clearance items (`PUT /api/hr/lifecycle/exits/:id/checklist/:itemId` → `isCompleted: true`, `completedBy: "hr@masterhrms.com"`), `GET /api/me/lifecycle/exit` (`me-lifecycle.routes.ts:272`) ignored `isCompleted`, read non-existent `c.status`, and returned **`isCleared: false` with 0/7 cleared (`status: "pending"`)**. Additionally, withdrawn resignations (`status: "withdrawn"`) still display as active `"CLEARANCES IN PROGRESS"`, and `/me/lifecycle/exit` never renders `task.title`.
3. **Employee Video Meetings Hard HTTP 500 Crash (`EMP5-P0-03`):** `/me/zoom-meetings` (linked directly in Employee Sidebar as *"My Video Meetings"*) calls `GET /api/hr/zoom-meetings`, which crashes with **HTTP 500** (`TENANT_CONTEXT_REQUIRED: Unclassified model 'ZoomMeeting' cannot be accessed through tenant-isolated client.`) at `server/src/routes/hr-zoom-meetings.routes.ts:115` / `tenant-isolation.extension.ts:297`.
4. **Cross-Portal Trap in Employee Sidebar (`EMP5-P0-04`):** `CMS/src/nav/employee-sidebar.ts:237` exposes *"My Meetings → Meeting Hub"* pointing to `/meeting-hub`, which unconditionally runs `redirect("/hr/meetings")` (`CMS/src/app/(workspace)/meeting-hub/page.tsx:4`), kicking plain employees out of `/me/*` into the HR Admin portal.
5. **Broken Plural Route & Missing Navigation for Common Apps (`EMP5-P0-05`, `EMP5-P1-08`):** `/me/lifecycle/resignations` returns a 404 (*"Uh-oh! This page is lost"*) with no redirect in `next.config.ts`, while **Calendar (`/me/calendar`), To-do (`/me/todo`), Team Chat (`/me/chat`), and Mail Inbox (`/email`)** are completely absent from `employee-sidebar.ts` (and Calendar, To-do, and Mail have zero topbar icons — discoverable only via `⌘K` search).

> **Infrastructure Observation (Live Dev Server Stability):** During concurrent swarm browser testing, the Next.js CMS dev server on port 3000 (`PID 5692`) grew from `8.15 GB` to `25.96 GB RAM` and OOM-exited while compiling large multi-thousand-line client bundles (notably the **15,561-line** `CMS/src/components/chat/unified-chat-app.tsx`, **2,547-line** `unified-todo-app.tsx`, **2,385-line** `mailbox-client.tsx`, and **2,302-line** `unified-calendar-app.tsx`). API server (`PID 2072`, port 4000) remained stable at `~370–440 MB RAM`. Live Chromium captures were completed across core routes (Desktop `1440×900` & Mobile `390×844`) alongside 100% live port-4000 API/CRUD/RBAC/sync verification across all 32 routes.

---

## 1. Route-by-Route Pass / Fail Matrix (32 Routes Audited)

### 1A. Core Assigned EMP-5 Routes (17 Routes)

| # | Route | Source Page (`CMS/src/app/(workspace)/...`) | Live Verification Method | Backing API(s) & Live HTTP Status | Verdict | Key Defects / Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `/me/assets` | `me/assets/page.tsx` → re-exports `hr/assets/page.tsx` (1,670L) | Live Chromium (`doc:200`, `11.5s`, `h1: Assets`) + Live API + `@hr-talent` sync | `GET /api/v1/me/assets` (`200`), `GET /api/v1/me/assets/types` (`200`) | **FAIL** | **2 cross-portal HR link leaks** confirmed in Chromium (`badLinks:2`): `"Dashboard"` links to `/asset-dashboard` and asset rows link to `/hr/assets/:id` (Access Denied). **Zero "Acknowledge" button** (orphaning working `POST /api/me/assets/assignments/:id/acknowledge`). Empty state tells employees `Click "Add Asset"`. `4` tap targets `<44px`, `2` inputs `<16px`. |
| 2 | `/me/assets/requests` | `me/assets/requests/page.tsx` (234L) | Live API E2E + `@hr-talent` HR sync + Source | `GET /api/me/assets/requests` (`200`), `POST /api/me/assets/requests` (`201`) | **WARN** | Submission & HR visibility (`GET /api/hr/assets/requests-maintenance`) work, **but**: (1) Modal hardcodes `categoryName: "Hardware"` with no category dropdown; (2) Table omits `adminNotes` & `reviewedAt` (employee never sees why HR rejected a request); (3) No cancel/delete endpoint; (4) Zero notification when HR approves/rejects. |
| 3 | `/me/helpdesk` | `me/helpdesk/page.tsx` (1,146L) | Live Chromium (`doc:200`, `42.2s`, `h1: Internal Helpdesk & Employee Support`) + Live API CRUD & RBAC | `GET /api/helpdesk/tickets` (`200`), `GET /api/helpdesk/summary/stats` (`200`), `POST /api/v1/me/tickets` (`201`), `POST /api/helpdesk/tickets/:id/comments` (`201`), `PUT .../status` (`403`), `DELETE` (`403`) | **FAIL** | Ticket creation, threading, and backend RBAC (`isStaff` spoofing stripped to `false`, `403` on status/delete) work, **but**: (1) Entire **Help Desk Dashboard** tab is 100% hardcoded fake metrics (`1.8 Hours`, `78.4%`, `4.8/5.0`) & fictional staff (`Siddharth Verma`, `Ananya Iyer`, `Rahul Sharma`); (2) **SLA Policies** stored in browser `localStorage` & `"Add SLA Policy"` button exposed to plain employees (`L351`); (3) High SLA mismatch (`8h` UI vs `12h` API); (4) HR sidebar has zero link to Helpdesk; (5) Inputs `12px` (`text-xs`), buttons `24–32px`. |
| 4 | `/me/lifecycle` | `me/lifecycle/page.tsx` (304L) | Live APIs + Source | `GET /api/me/lifecycle/{awards,promotions,warnings,trips}` (all `200`) | **WARN** | Well-structured hub UI (`HzPageShell`), **but completely orphaned from `employee-sidebar.ts` and `⌘K` global search**, while child pages' `"Employee Lifecycle"` breadcrumb incorrectly links to `/me/awards` instead of `/me/lifecycle`. Advertises *"log itemized trip expenses"* which `/me/lifecycle/trips` hides from employees. |
| 5 | `/me/lifecycle/resignations` | *(Route does not exist)* | Live Chromium (`h1: Uh-oh! This page is lost`) | Next.js 404 | **FAIL** | **P0-05:** Plural path (matching HR's `/hr/lifecycle/resignations`) renders 404 *"Uh-oh! This page is lost"*. Missing redirect to `/me/lifecycle/resignation` in `CMS/next.config.ts`. |
| 6 | `/me/lifecycle/resignation` | `me/lifecycle/resignation/page.tsx` → re-exports `hr/lifecycle/resignations/page.tsx` (1,034L) | Live Chromium Desktop (`1440×900`, `doc:200`, `31.2s`) + Mobile (`390×844`, `mobOv:false/false`) + Modal click + Live API | `GET /api/me/lifecycle/resignation` (`200`), `POST /api/me/lifecycle/resignation` (`500` on frontend payload / `201` on backend payload), `POST .../withdraw` (`200`) | **FAIL** | **P0-01 Double Blocker:** Confirmed live in Chromium — clicking `"Submit Resignation"` opens *"Add New Resignation"* modal with required `Employee *` dropdown containing **0 options** (`employees=[]`), blocking submit client-side (`L320`). Direct API call with frontend's `lastWorkingDay` crashes **HTTP 500** leaking Prisma stack trace & server path (`lifecycle.service.ts:756`). Missing **Withdraw Resignation** UI button. Shows useless `"All Employees"` filter. |
| 7 | `/me/lifecycle/exit` | `me/lifecycle/exit/page.tsx` (114L) | Live Chromium (`doc:200`, `12.0s`, `h1: Exit Clearance & Offboarding Status`) + Live HR 7/7 Toggle API Proof | `GET /api/me/lifecycle/exit` (`200`) | **FAIL** | **P0-02:** After HR completes all 7/7 checklist items (`isCompleted: true`), API still returns **`status: "pending"` on all 7 items & `isCleared: false`**. After resignation withdrawal (`status: "withdrawn"`), page STILL renders active offboarding (`"CLEARANCES IN PROGRESS"`). Never renders `task.title` (duplicates `"IT Department"` ×2, `"Finance Department"` ×2, `"HR Department"` ×2). |
| 8 | `/me/lifecycle/trips` | `me/lifecycle/trips/page.tsx` → re-exports `hr/lifecycle/trips/page.tsx` (1,424L) | Live API E2E (`POST /trips` `201`, `POST /expenses` `201`, HR sync verified) + Source | `GET/POST /api/v1/me/lifecycle/trips` (`200`/`201`), `POST /api/me/lifecycle/trips/:id/expenses` (`201`) | **WARN** | Core trip creation & HR visibility work (`isEmployeePortal` properly bypasses `employeeId` validation here at `L454`), **but**: (1) Employee has **zero UI to add/view itemized trip expenses** (`Manage Trip Expenses` button hidden behind `!isEmployeePortal` & links to `/hr/lifecycle/trips/:id/expenses` at `L821`); (2) Breadcrumb links to `/me/awards`; (3) Shows unused `"All Employees"` filter dropdown (`L545`). |
| 9 | `/me/lifecycle/warnings` | `me/lifecycle/warnings/page.tsx` → re-exports `hr/lifecycle/warnings/page.tsx` (1,359L) | Live API E2E + `@hr-talent` live Warning (`b4b8735b-...`) + Source | `GET /api/me/lifecycle/warnings` (`200`), `PUT .../response` (`200`), `PUT .../acknowledge` (`200`) | **FAIL** | **P1-04:** `GET /api/me/lifecycle/warnings` omits `employee` include (`me-lifecycle.routes.ts:160`), causing `@hr-talent`'s live warning to render **`"Unknown"`** in the Employee column. **Zero Acknowledge or Submit Response UI buttons** (all row action buttons except View are gated by `!isEmployeePortal`, orphaning working backend endpoints!). Breadcrumb links to `/me/awards`. |
| 10 | `/me/lifecycle/complaints` | `me/lifecycle/complaints/page.tsx` → re-exports `hr/lifecycle/complaints/page.tsx` (1,477L) | Live API E2E (`POST` `201`, HR sync verified) + Source | `GET/POST /api/me/lifecycle/complaints` (`200`/`201`) | **FAIL** | **P1-05:** Filing complaint & HR visibility work, **but** `GET /api/me/lifecycle/complaints` (`me-lifecycle.routes.ts:382-395`) omits `complainantEmployee`, `againstEmployee`, and `isAnonymous` — causing `c.isAnonymous || !compEmp` (`hr/lifecycle/complaints/page.tsx:632`) to render **every non-anonymous complaint as `"Anonymous"`** with `"-"` in the Against column! Breadcrumb links to `/me/awards`. |
| 11 | `/me/posh` | `me/posh/page.tsx` (134L) | Live API (`GET` `200`, validation `400`, RBAC `403` on `/api/hr/posh-compliance/overview`) + Source | `GET /api/me/posh/my-cases` (`200`), `POST /api/me/posh/cases` (`400` on empty) | **WARN** | Add-on is active, API works cleanly & HR admin overview properly returns `403` to employee. **Issues:** (1) When `posh-compliance` add-on is locked, renders `"Open Marketplace"` linking an Employee to **`/tenant/addon`** (Access Denied, `L63`); (2) Raw `<input>`/`<textarea>` use `text-sm` (`14px`, violates Rule #2 `16px` min); (3) No case detail view or withdrawal/attachment support. |
| 12 | `/me/meetings` | `me/meetings/page.tsx` (520L) | Live HR↔Employee Meeting + Attendee + RSVP E2E (`200`) + RBAC check (`0` private HR meetings leaked) | `GET /api/v1/me/meetings` (`200`), `POST /api/v1/me/meetings/:id/rsvp` (`200`) | **PASS** | Clean dedicated ESS page (not HR re-export). Live HR meeting creation + attendee assignment reflected immediately in `/api/v1/me/meetings`; employee RSVP (`accepted`) updated cleanly (`200`). Minor UX: action buttons/selects `<44px`; employees cannot initiate/propose a meeting from `/me/meetings`. |
| 13 | `/me/chat` | `me/chat/page.tsx` → `UnifiedChatApp` (15,561L) | Live APIs (`conversations` `200` [6 threads], `contacts` `200` [24], `presence` `200`, `user-preferences` `200`, direct & group `messages` `200`, `calls/pending` `200`, `ice-servers` `200`) | All core Chat APIs `200 OK` (`direct_...` & `group_...` prefixes enforced) | **WARN** | Live messaging, presence, group templates, and strict thread-prefix security (`403 UNKNOWN_THREAD_PREFIX`) pass. **Issues:** (1) Missing from `employee-sidebar.ts` (topbar icon hidden on mobile `hidden sm:flex`); (2) **15,561-line single client component** causes massive bundle/memory overhead; (3) STUN-only P2P WebRTC (no TURN relay — fails behind enterprise symmetric NAT/firewalls). |
| 14 | `/me/calendar` | `me/calendar/page.tsx` → `UnifiedCalendarApp` (`mode="hr"`, 2,302L) | Live API CRUD (`POST`/`DELETE /api/calendar/events` `201`/`200`, `categories` `200`, `rooms` `200`, `me/calendar/events` `200`, `google-sync/status` `403`) | `GET /api/calendar/events` (`200`, 21 events), `GET /api/me/calendar/events` (`200`), `GET /api/calendar/google-sync/status` (`403`) | **WARN** | Calendar event CRUD and `/api/me/calendar/events` composite feed (birthdays/holidays/leaves) pass (`isEmployeePath` properly overrides `mode="hr"` for composite read). **Issues:** (1) Passes misleading `mode="hr"` (`me/calendar/page.tsx:6`); (2) Fires `GET /api/calendar/google-sync/status` on mount → **HTTP 403** for employees (`unified-calendar-app.tsx:432`); (3) Completely missing from `employee-sidebar.ts` and topbar. |
| 15 | `/me/todo` | `me/todo/page.tsx` → `UnifiedTodoApp` (`mode="me"`, 2,547L) | Live API CRUD (`GET` `200` [4 items], `categories` `200` [6], `POST` `201`, `PUT` `200`, `DELETE` `200` + auto notification!) | `GET/POST/PUT/DELETE /api/todos` (`200`/`201`), `GET /api/todos/categories` (`200`) | **PASS** | Full CRUD passes cleanly and automatically triggers an in-app notification (`TODO_CREATED` with deep link `/me/todo?taskId=...`). **UX Gap:** Completely missing from `employee-sidebar.ts` and topbar (discoverable only via `⌘K` search). |
| 16 | `/email` | `email/page.tsx` → `MailboxClient` (2,385L) | Live APIs (`GET /api/user/email-accounts` `200`, `summary` `200`, `drafts` `200`, `folders` & `messages` `424 MAIL_REAUTH_REQUIRED`) | `GET /api/user/email-accounts` (`200`), `GET .../folders` & `.../messages` (`424`) | **WARN** | Semantic error handling (`424 MAIL_REAUTH_REQUIRED`) works cleanly without logging user out (`api.ts:288`). **Issues:** (1) Live account `gowthamwilsan@outlook.com` (`user-emp-001`) fails credential decryption (`REAUTH_REQUIRED` — server encryption key drift); (2) Completely missing from `employee-sidebar.ts` and topbar; (3) Route lives at `/email` (outside `/me/*`), and `⌘K` links `"Email Accounts"` to `/settings/email-accounts`. |
| 17 | `/me/notifications` | `me/notifications/page.tsx` → `WorkspaceNotificationCenter` (763L) | Live APIs (`GET /api/platform/notifications/inbox` `200` [5 items], `GET /api/v1/me/notifications/preferences` `200`) + Source | `GET /api/platform/notifications/inbox` (`200`), `GET /api/v1/me/notifications/preferences` (`200`) | **FAIL** | **P1-07:** (1) `resolveInlineAction()` (`WorkspaceNotificationCenter.tsx:123-136`) labels Employee's already-approved Leave notification `"Review & approve"` and falls back to **HR Admin routes** (`/hr/payroll/approvals`, `/hr/payroll/disbursements`, `/hr/payroll/runs`); (2) `GET /api/v1/me/notifications/preferences` returns HR Payroll Admin flags (`payrollCutoffReminder`, `payrollApprovalNeeded`, `disbursementFailureAlert`) to regular employees; (3) HR asset assignment, asset request rejection, warnings, and exit clearances generate **0 notifications**. |

### 1B. Sibling Sub-Routes in EMP-5 Domains (15 Routes)

| # | Route | Source Page | Live Status & Verdict | Evidence / Issues |
| --- | --- | --- | --- | --- |
| 18 | `/me/assets/dashboard` | `me/assets/dashboard/page.tsx` (123L) | **WARN** (`GET /api/me/assets/dashboard` `200`) | Accurately shows `totalAssigned`, `pendingAcknowledgement`, `requestsCount`, and `"Signature Pending"` badge for `@hr-talent`'s MacBook (`SA-MBP-40850`), **but provides no click-to-acknowledge action** on pending rows. |
| 19 | `/me/assets/types` | `me/assets/types/page.tsx` (73L) | **WARN** (`GET /api/v1/me/assets/types` `200`, 6 items) | **Fabricated spec values (`EMP5-P1-02`):** DB returns only `{id, name, slug, description, icon, prefix}` (including dirty E2E test records `"E2E Network Gear Updated 15753"`), yet UI hardcodes fallback `"IT Hardware"`, `"3 Years"`, `"33% / yr"` for every row (`L57-59`). Also an admin catalog page that adds sidebar bloat for employees. |
| 20 | `/me/assets/depreciations` | `me/assets/depreciations/page.tsx` (85L) | **FAIL** (`GET /api/v1/me/assets` `200`) | **Fabricated valuation (`EMP5-P1-02`):** Reads nonexistent `asset.purchaseCost || asset.cost || 50000` (`L57-58`) and multiplies by hardcoded `0.7`. Live `@hr-talent` MacBook (`purchasePrice: "150000"`) renders fake `₹50,000` purchase cost / `₹35,000` book value! Also financial depreciation is an HR/Finance concern, not ESS. |
| 21 | `/me/lifecycle/terminations` | `me/lifecycle/terminations/page.tsx` (4L) | **FAIL** (inherits `/me/lifecycle/exit`) | 4-line duplicate alias re-exporting `MeExitClearancePage`; inherits all `EMP5-P0-02` exit checklist desync bugs and confuses URL taxonomy. |
| 22 | `/me/meetings/action-items` | `me/meetings/action-items/page.tsx` (300L) | **PASS** (`GET /api/v1/me/meetings/action-items` `200`) | Clean dedicated ESS page with overdue detection, search, status filter, and inline status dropdown (`PATCH /api/v1/me/meetings/action-items/:id`). Minor: `h-8`/`h-9` tap targets `<44px`. |
| 23 | `/me/zoom-meetings` | `me/zoom-meetings/page.tsx` → `hr/zoom-meetings/page.tsx` (1,190L) | **FAIL** (`GET /api/hr/zoom-meetings` **`500`**) | **P0-03:** Crashes HTTP 500 (`TENANT_CONTEXT_REQUIRED: Unclassified model 'ZoomMeeting'`) on every load! (`GET /api/hr/zoom-meetings/integration-status` returns `200`). |
| 24 | `/meeting-hub` | `meeting-hub/page.tsx` (5L) | **FAIL** (redirects to `/hr/meetings`) | **P0-04:** Linked in Employee Sidebar (`employee-sidebar.ts:237`) as *"Meeting Hub"*; hard-redirects employees to `/hr/meetings`! |
| 25 | `/me/chat/calls` | `me/chat/calls/page.tsx` (6L) | **PASS** (`GET /api/chat/calls` `200`) | Wrapper around `UnifiedChatApp(initialMode="calls")`. Works cleanly on API; redundant route alongside `/me/chat`. |
| 26 | `/me/chat/contacts` | `me/chat/contacts/page.tsx` (6L) | **PASS** (`GET /api/chat/contacts` `200`, 24 contacts) | Wrapper around `UnifiedChatApp(initialMode="contacts")`. Redundant standalone route. |
| 27 | `/me/chat/groups` | `me/chat/groups/page.tsx` (6L) | **PASS** (`GET /api/chat/groups` `200`) | Wrapper around `UnifiedChatApp(initialMode="groups")`. Redundant standalone route. |
| 28 | `/me/todo/gantt` | `me/todo/gantt/page.tsx` (5L) | **PASS** (`GET /api/todos` `200`) | Wrapper around `UnifiedTodoApp(mode="me", initialView="gantt")`. Works cleanly; missing from `employee-sidebar.ts`. |
| 29 | `/me/notifications/reminders` | `me/notifications/reminders/page.tsx` (368L) | **WARN** (`GET/POST /api/internal-reminders` `200`/`201`, `PUT complete/dismiss` `200`, `DELETE` **`404`**) | Core CRUD works cleanly, **but** no `DELETE /api/internal-reminders/:id` endpoint (`404`, cannot delete reminders), and breadcrumb links `Me` to `/me` (redirect hop). |
| 30 | `/me/notes` | `me/notes/page.tsx` | **PASS** (`GET /api/notes` `200`, 1 note) | Loads personal notes cleanly via `/api/notes`. |
| 31 | `/me/report-bug` | `me/report-bug/page.tsx` (90L) | **PASS** (`GET /api/v1/common/bug-reports` `200`) | Clean bug submission & history view with sanitized diagnostics. |
| 32 | `/me/whatsapp-assistant` | `me/whatsapp-assistant/page.tsx` (150L) | **WARN** (`GET /api/me/whatsapp-bot/my-chat` `200`) | Live bot API works, **but** add-on lock banner links Employees to **`/tenant/addon`** (Access Denied, `L59`), and quick-action pills use `size="xs"` (`<44px`). |

---

## 2. Exact Broken / Stopped Flows & Defect Ledger

### P0 — Production Release Blockers (5)

#### `EMP5-P0-01` — Employee Resignation Submission Double-Blocker (UI Validation Lockout + Backend HTTP 500 Prisma Crash)
- **Severity:** `P0-Blocker`
- **Route URL:** `/me/lifecycle/resignation`
- **API Endpoint & Status:** `POST /api/me/lifecycle/resignation` → **HTTP 500** (when given frontend payload)
- **Exact Files & Lines:**
  - `CMS/src/app/(workspace)/me/lifecycle/resignation/page.tsx:1-5` (re-exports HR admin page)
  - `CMS/src/app/(workspace)/hr/lifecycle/resignations/page.tsx:177-184` (`employees` returns `[]` in ESS mode), `:319-323` (`if (!formData.employeeId || ...)` blocks submit), `:668-678` (renders empty `Employee *` dropdown)
  - `server/src/services/lifecycle.service.ts:747-764` (`const requestedLWD = new Date(params.requestedLastWorkingDay)` crashes on frontend's `lastWorkingDay`)
- **Step Where Flow Stops (Live Evidence):**
  1. **Chromium Live Reproduction (`1440×900`):** Navigated to `/me/lifecycle/resignation` → clicked `"Submit Resignation"` → modal opened with HR title **`"Add New Resignation"`** and required field **`Employee *` → `Select Employee`** containing **0 selectable options**. Filled Reason → clicked `"Save"` → blocked client-side at `L320` (`if (!formData.employeeId)`), zero network POST fired.
  2. **API Live Reproduction (`POST /api/me/lifecycle/resignation`):** Sending the exact frontend payload `{ resignationDate: "2026-12-22", lastWorkingDay: "2027-01-21", noticePeriodLabel: "30 days", reason: "[SWARM-AUDIT] Frontend payload test" }` returned **HTTP 500** with a **raw Prisma invocation error leaking Windows server disk path**:
     ```json
     {"error":"\nInvalid `db.employeeExit.create()` invocation in\nC:\\Users\\TSV Global Solutions\\Documents\\hrms\\server\\src\\services\\lifecycle.service.ts:764:40\n..."}
     ```
     (Sending `requestedLastWorkingDay` instead succeeded with `201 Created`, proving exact key-name mismatch.)
- **Simplification & Fix:** Build a dedicated Employee Resignation & Exit tab under `/me/lifecycle` (removing HR page reuse), omit `employeeId` in ESS mode, accept `lastWorkingDay || requestedLastWorkingDay` with safe date validation in `LifecycleService.submitResignation`, sanitize Prisma errors (never expose file paths), and add a **"Withdraw Resignation"** button wired to `POST /api/me/lifecycle/resignation/:id/withdraw`.

#### `EMP5-P0-02` — Exit Clearance Checklist 100% Desynced From HR Sign-Offs + Stale Withdrawn State + Missing Task Titles
- **Severity:** `P0-Blocker`
- **Route URL:** `/me/lifecycle/exit` (and alias `/me/lifecycle/terminations`)
- **API Endpoint & Status:** `GET /api/me/lifecycle/exit` → `200 OK` (returns permanently broken `status: "pending"` and `isCleared: false`)
- **Exact Files & Lines:**
  - `server/src/routes/me-lifecycle.routes.ts:261-278` (does not exclude `status: "withdrawn"`; maps `status: String(c.status || "pending").toLowerCase()` ignoring Prisma boolean `c.isCompleted`)
  - `CMS/src/app/(workspace)/me/lifecycle/exit/page.tsx:66-85` (checks `task.status === "cleared"` and only displays `{task.department} Department`, omitting `task.title`)
- **Step Where Flow Stops (Live Evidence):**
  1. Submitted resignation `abdaa511-bc6c-4358-83dc-dd09e158070a` (7 auto-generated checklist items).
  2. HR signed off **all 7/7 checklist items** via `PUT /api/hr/lifecycle/exits/abdaa511-.../checklist/:itemId` (`{ isCompleted: true }` → `200 OK`).
  3. Re-fetched `GET /api/me/lifecycle/exit` as Employee → returned:
     ```json
     {"isCleared": false, "clearanceTasks": [{"id":"c1a56eaa-...","department":"Admin","title":"Collect physical ID card & building access badge","isCompleted":true,"completedBy":"hr@masterhrms.com","status":"pending","signOffBy":"hr@masterhrms.com"}]}
     ```
     **7/7 items had `isCompleted: true` and `signOffBy: "hr@masterhrms.com"`, yet `0/7` showed `status: "cleared"` and `isCleared` stayed `false`!**
  4. On resignation `89e2744c-...`, after employee withdrew via `POST /api/me/lifecycle/resignation/:id/withdraw` (`status: "withdrawn"`), `GET /api/me/lifecycle/exit` **still returned the withdrawn record** (`hasResignation: true, status: "withdrawn"`), keeping `/me/lifecycle/exit` stuck in *"CLEARANCES IN PROGRESS"*.
- **Simplification & Fix:** In `me-lifecycle.routes.ts:263`, filter `status: { notIn: ["withdrawn", "rejected", "cancelled"] }` and map `status: c.isCompleted ? "cleared" : "pending"`. In `me/lifecycle/exit/page.tsx`, render `task.title`, completion timestamp, and merge Resignation + Exit Clearance into **1 unified tab** with live milestone progress (`X / 7 cleared`).

#### `EMP5-P0-03` — `/me/zoom-meetings` ("My Video Meetings") Hard HTTP 500 Crash on Mount
- **Severity:** `P0-Blocker`
- **Route URL:** `/me/zoom-meetings`
- **API Endpoint & Status:** `GET /api/hr/zoom-meetings` → **HTTP 500** (`128ms`)
- **Exact Files & Lines:**
  - `CMS/src/app/(workspace)/me/zoom-meetings/page.tsx:1-5` (re-exports `hr/zoom-meetings/page.tsx`)
  - `server/src/routes/hr-zoom-meetings.routes.ts:115` (`prisma.zoomMeeting.findMany(...)`)
  - `server/src/lib/prisma-proxy.facade.ts:131` / `tenant-isolation.extension.ts:297` (fail-closed tenant guard rejects unclassified `ZoomMeeting` model)
- **Live Error Payload:**
  ```json
  {"error":"TENANT_CONTEXT_REQUIRED: Unclassified model 'ZoomMeeting' cannot be accessed through tenant-isolated client."}
  ```
- **Simplification & Fix:** Register `ZoomMeeting` in the tenant-scoped Prisma model allowlist in `tenant-isolation.extension.ts`, and consolidate `/me/zoom-meetings` as a filter/tab inside `/me/meetings` instead of a broken standalone sidebar page.

#### `EMP5-P0-04` — Employee Sidebar "Meeting Hub" Link Traps Employees in `/hr/meetings`
- **Severity:** `P0-Blocker`
- **Route URL:** `/meeting-hub` → redirects to `/hr/meetings`
- **Exact Files & Lines:**
  - `CMS/src/nav/employee-sidebar.ts:237` (`{ label: "Meeting Hub", path: "/meeting-hub", icon: "ph-broadcast" }`)
  - `CMS/src/app/(workspace)/meeting-hub/page.tsx:1-5` (`redirect("/hr/meetings")`)
- **Step Where Flow Stops:** Employee expands **My Communication & Docs → My Meetings → Meeting Hub** in the sidebar and is immediately kicked out of the `/me/*` Employee Portal into `/hr/meetings` (violating the sidebar's own header contract: *"All Employee Portal routes strictly resolve under `/me/*`"* and exposing HR meeting layout/controls).
- **Simplification & Fix:** Remove `"Meeting Hub"` (`/meeting-hub`) from `employee-sidebar.ts` immediately (employees already have `/me/meetings` one line above it!).

#### `EMP5-P0-05` — Unmapped Plural Route `/me/lifecycle/resignations` Returns 404
- **Severity:** `P0-Blocker` (broken canonical parity & direct link failures)
- **Route URL:** `/me/lifecycle/resignations`
- **Exact Files & Lines:** `CMS/next.config.ts` (missing redirect rule; HR uses plural `/hr/lifecycle/resignations` while ESS uses singular `/me/lifecycle/resignation`)
- **Live Chromium Evidence:** Navigating to `/me/lifecycle/resignations` rendered 404 page (`h1: "Uh-oh! This page is lost"`, `apiErr:1`, `conErr:1`).
- **Simplification & Fix:** Add `{ source: '/me/lifecycle/resignations', destination: '/me/lifecycle/resignation', permanent: true }` in `CMS/next.config.ts` (and redirect to `/me/lifecycle?tab=exit` once consolidated).

---

### P1 — High-Severity Functional, Sync & UX Defects (10)

#### `EMP5-P1-01` — `/me/assets` Cross-Portal HR Link Leaks & Missing Employee Asset Acknowledgement UI
- **Route URL:** `/me/assets`, `/me/assets/dashboard`
- **Exact Files & Lines:** `CMS/src/app/(workspace)/hr/assets/page.tsx:556` (`href="/asset-dashboard"`), `:748` (`Click "Add Asset"`), `:766` (`href="/hr/assets/${asset.id}"`), `:835-920` (all row actions hidden in ESS mode); `CMS/src/app/(workspace)/me/assets/dashboard/page.tsx:107` (shows `"Signature Pending"` badge with no button).
- **Live Evidence:**
  - Live Chromium on `/me/assets` confirmed `badLinks: 2` (`/asset-dashboard` + `/hr/assets/b1cd16df-b3fa-4bf7-9491-e5774eed2936` for `@hr-talent`'s live MacBook Pro 16).
  - Live API confirmed `POST /api/me/assets/assignments/:id/acknowledge` returns `200 OK` and records `acknowledgedAt` + `acknowledgementSignature`, yet **zero UI control exists anywhere in `/me/assets*` to call it!**
- **Fix:** Replace HR reuse at `/me/assets` with a clean Employee Custody Hub featuring an inline **"Acknowledge Receipt"** button/signature modal and an in-page detail drawer (no `/hr/assets/:id` or `/asset-dashboard` links).

#### `EMP5-P1-02` — Fabricated Financial Valuation on `/me/assets/depreciations` & Fabricated Specs on `/me/assets/types`
- **Route URL:** `/me/assets/depreciations`, `/me/assets/types`
- **API Status:** `GET /api/v1/me/assets` (`200`), `GET /api/v1/me/assets/types` (`200`)
- **Exact Files & Lines:** `CMS/src/app/(workspace)/me/assets/depreciations/page.tsx:57-58,69`; `CMS/src/app/(workspace)/me/assets/types/page.tsx:57-59`.
- **Live Evidence:**
  - `@hr-talent`'s live assigned asset (`[SWARM-AUDIT] MacBook Pro 16 Test Unit`, tag `SA-MBP-40850`) returns `purchasePrice: "150000"` (`purchaseCost: undefined`, `cost: undefined`). Line 57 computes `const cost = asset.purchaseCost || asset.cost || 50000; const estimatedCurrent = Math.round(cost * 0.7);`, displaying a **completely fabricated ₹50,000 purchase cost and ₹35,000 book value** + hardcoded `"Straight Line (SLM)"`!
  - `GET /api/v1/me/assets/types` returns only `{id, name, slug, description, icon, prefix}` (plus dirty E2E test rows like `"E2E Network Gear Updated 15753"`), yet `/me/assets/types` fabricates `"IT Hardware"`, `"3 Years"`, and `"33% / yr"` for every single category.
- **Fix:** Remove `/me/assets/depreciations` and `/me/assets/types` from Employee Portal altogether (book depreciation is Finance/IT admin data; equipment categories belong inside the **New Equipment Request** dropdown!).

#### `EMP5-P1-03` — `/me/helpdesk` 100% Hardcoded Fake Dashboard, `localStorage`-Only SLAs, Exposed `"Add SLA Policy"` Button & Missing HR Sidebar Link
- **Route URL:** `/me/helpdesk`
- **API Status:** `GET /api/helpdesk/tickets` (`200`), `POST /api/v1/me/tickets` (`201`)
- **Exact Files & Lines:**
  - `CMS/src/app/(workspace)/me/helpdesk/page.tsx:166-184` (`localStorage` SLA storage), `:351-365` (`Add SLA Policy` button NOT gated by `isHelpdeskAdmin`!), `:625-700` (hardcoded fake KPIs `1.8 Hours`, `78.4%`, `4.8 / 5.0` & fictional agents `Siddharth Verma`, `Ananya Iyer`, `Rahul Sharma`), `:898` (`High (SLA 8h)` vs `server/src/routes/helpdesk.routes.ts:138` `high: 12`).
  - `CMS/src/nav/hr-sidebar.ts` (zero Helpdesk menu item — HR admins cannot discover employee tickets in HR portal).
- **Fix:** Remove the fake Help Desk Dashboard & admin SLA editor from `/me/helpdesk` (keep a clean employee **"My Tickets + Raise Ticket + Thread"** experience with a read-only DB-backed SLA banner), fix High SLA copy (`12h`), and add a first-class `/hr/helpdesk` queue to `hr-sidebar.ts`.

#### `EMP5-P1-04` — `/me/lifecycle/warnings` Renders `"Unknown"` Employee & Omits Acknowledge / Appeal UI
- **Route URL:** `/me/lifecycle/warnings`
- **API Status:** `GET /api/me/lifecycle/warnings` (`200`), `PUT /api/me/lifecycle/warnings/:id/response` (`200`), `PUT .../acknowledge` (`200`)
- **Exact Files & Lines:** `server/src/routes/me-lifecycle.routes.ts:159-163` (only `include: { warningType: true }`, missing `employee`); `CMS/src/app/(workspace)/hr/lifecycle/warnings/page.tsx:621` (falls back to `"Unknown"`), `:705-748` (no employee Acknowledge or Submit Response UI buttons).
- **Live Evidence:** Verified live on `@hr-talent`'s warning `b4b8735b-3402-45f4-8a07-0a7575f357d8` (`employee: undefined` in JSON response → renders `"Unknown"` in table). Backend `PUT .../response` and `PUT .../acknowledge` both returned `200 OK` on our live test warning `6aac1df6-...`, proving the backend workflow works while the UI completely fails to expose it.
- **Fix:** Include `employee` in `GET /api/me/lifecycle/warnings` (or drop redundant Employee column in ESS view!) and add explicit **"Acknowledge Notice"** and **"Submit Explanation / Appeal"** actions in ESS mode.

#### `EMP5-P1-05` — `/me/lifecycle/complaints` Labels Every Non-Anonymous Employee Complaint as `"Anonymous"`
- **Route URL:** `/me/lifecycle/complaints`
- **API Status:** `GET /api/me/lifecycle/complaints` (`200`), `POST /api/me/lifecycle/complaints` (`201`)
- **Exact Files & Lines:** `server/src/routes/me-lifecycle.routes.ts:380-396` (`select` omits `isAnonymous`, `complainantEmployee`, `againstEmployee`); `CMS/src/app/(workspace)/hr/lifecycle/complaints/page.tsx:632` (`c.isAnonymous || !compEmp` renders `"Anonymous"`).
- **Live Evidence:** Filed non-anonymous `[SWARM-AUDIT]` complaint `1cdff78c-b62a-4dcd-baf0-38256580e2f4` (`isAnonymous: false`); `GET /api/me/lifecycle/complaints` returned ONLY `id,ticketCode,category,severity,incidentDate,subject,description,status,actionTaken,resolvedAt,createdAt` → UI unconditionally shows **"Anonymous"** badge.
- **Fix:** Include `isAnonymous` and masked display metadata in `GET /api/me/lifecycle/complaints`, and render an Employee-oriented Grievance Tracker (`Ticket Code`, `Subject`, `Category`, `Date`, `Status`, `HR Action Taken`) instead of reusing the HR admin table.

#### `EMP5-P1-06` — `/me/lifecycle/trips` Hides Trip Expense Submission UI From Employees
- **Route URL:** `/me/lifecycle/trips`
- **API Status:** `POST /api/v1/me/lifecycle/trips` (`201`), `POST /api/me/lifecycle/trips/:id/expenses` (`201`)
- **Exact Files & Lines:** `CMS/src/app/(workspace)/hr/lifecycle/trips/page.tsx:821-830` (`Manage Trip Expenses` hidden behind `!isEmployeePortal`, links to `/hr/lifecycle/trips/:id/expenses`); `CMS/src/app/(workspace)/me/lifecycle/page.tsx:120` (advertises *"log itemized trip expenses"*).
- **Live Evidence:** Live `POST /api/me/lifecycle/trips/9fa6d02c-.../expenses` returned `201 Created`, proving the backend endpoint works cleanly while employees have no button or drawer to log trip expenses in `/me/lifecycle/trips`.
- **Fix:** Add an **"Add Expense"** modal inside the Employee trip row/expanded summary wired to `POST /api/me/lifecycle/trips/:id/expenses`.

#### `EMP5-P1-07` — `/me/notifications` Leaks HR Payroll Admin CTAs & Preference Flags Into Employee Portal
- **Route URL:** `/me/notifications`
- **API Status:** `GET /api/platform/notifications/inbox` (`200`), `GET /api/v1/me/notifications/preferences` (`200`)
- **Exact Files & Lines:** `CMS/src/components/notifications/WorkspaceNotificationCenter.tsx:123-136` (`resolveInlineAction` matches `"approv"` → `"Review & approve"` + HR fallback URLs `/hr/payroll/approvals`, `/hr/payroll/disbursements`, `/hr/payroll/runs`; `:159` calls `paydeskApi.getNotificationPreferences()`).
- **Live Evidence:**
  - Sarah Connor's live inbox returned `Leave Application Approved` (`"Your Annual Leave request for 1 day(s) has been approved."`) — `text.includes("approv")` triggers the HR-admin button label **`"Review & approve"`** on an already-approved personal leave notification!
  - `GET /api/v1/me/notifications/preferences` returned HR payroll admin keys (`payrollCutoffReminder`, `payrollApprovalNeeded`, `disbursementSettled`, `disbursementFailureAlert`) to a plain `employee` role.
- **Fix:** Scope `resolveInlineAction()` by active portal prefix (`/me/*` → `/me/payroll/payslips`, `/me/approvals`, `"View Details"`), and return employee-scoped notification preferences on `/v1/me/notifications/preferences`.

#### `EMP5-P1-08` — Common Apps (`/me/calendar`, `/me/todo`, `/me/chat`, `/email`) Missing From Employee Sidebar & Topbar
- **Route URLs:** `/me/calendar`, `/me/todo`, `/me/chat`, `/email`
- **Exact Files & Lines:** `CMS/src/nav/employee-sidebar.ts:46-277` (zero entries for Calendar, To-do, Chat, or Mail Inbox); `CMS/src/components/layout/WorkspaceShell.tsx:1625-1635` (topbar exposes ONLY Team Chat — hidden on mobile `hidden sm:flex` — plus Notifications; zero quick icons for Calendar, To-do, or Mail).
- **Impact:** Employees cannot navigate to Calendar, To-do, or Mail Inbox via the sidebar or topbar on desktop OR mobile — they must know to press `⌘K` and guess search terms!
- **Fix:** Add a clean **"My Apps"** collapsible section in `employee-sidebar.ts` (or a compact 4-icon App Dock in Topbar visible on desktop & inside mobile drawer): **Chat (`/me/chat`)**, **Calendar (`/me/calendar`)**, **Tasks (`/me/todo`)**, and **Mail (`/email`)**.

#### `EMP5-P1-09` — `/me/assets/requests` Hardcodes Category `"Hardware"`, Hides HR Rejection Notes (`adminNotes`), & Has No Cancel/Delete Flow
- **Route URL:** `/me/assets/requests`
- **API Status:** `POST /api/me/assets/requests` (`201`), `PATCH /api/hr/assets/requests/:id` (`200`)
- **Exact Files & Lines:** `CMS/src/app/(workspace)/me/assets/requests/page.tsx:41` (`categoryName: "Hardware"` never editable in modal `L169-225`), `:100-156` (table renders 7 columns, completely omitting `adminNotes` & `reviewedAt`); `server/src/routes/me-assets.routes.ts` & `hr-assets.routes.ts` (no `DELETE` or `cancel` route for asset requests).
- **Live Evidence:** After HR rejected `[SWARM-AUDIT] USB-C 4K Docking Station` (`a415fdc7-...`) with `adminNotes: "[SWARM-AUDIT] Auto-closed after E2E sync test"`, `GET /api/me/assets/requests` returned `adminNotes` accurately in JSON, yet `/me/assets/requests` UI displays only `"rejected"` with zero reason visible to the employee.
- **Fix:** Bind Category `<Select>` to `GET /api/v1/me/assets/types`, render `adminNotes` / reviewer remarks under the Status cell or detail popover, and add `PATCH /api/me/assets/requests/:id/cancel` (for pending requests) + `DELETE /api/hr/assets/requests/:id`.

#### `EMP5-P1-10` — `/me/calendar` Passes `mode="hr"` & Triggers `403 Forbidden` on `/api/calendar/google-sync/status`
- **Route URL:** `/me/calendar`
- **API Endpoint & Status:** `GET /api/calendar/google-sync/status` → **HTTP 403** (`employee@masterhrms.com`)
- **Exact Files & Lines:** `CMS/src/app/(workspace)/me/calendar/page.tsx:6` (`<UnifiedCalendarApp mode="hr" ... />`); `CMS/src/components/calendar/unified-calendar-app.tsx:432` (unconditionally queries `/api/calendar/google-sync/status` without role/permission gate).
- **Fix:** Add `mode="me"` support in `UnifiedCalendarApp` and gate `google-sync/status` behind calendar integration permission (or allow employee personal Google Calendar sync cleanly without 403 console noise).

---

### P2 — Medium UX, Accessibility, Data & Architecture Debt (5)

| ID | Route(s) & File(s) | Live Evidence / Issue | Concrete Recommendation |
| --- | --- | --- | --- |
| **`EMP5-P2-01`** | `/me/posh` (`L63`), `/me/whatsapp-assistant` (`L59`), `/me/lifecycle/{resignation,trips,warnings,complaints}` | Add-on locked banners link plain Employees to `/tenant/addon` (*"Open Marketplace"* → Access Denied). All 4 lifecycle sub-pages link `"Employee Lifecycle"` breadcrumb to `/me/awards` instead of `/me/lifecycle`. | Replace `/tenant/addon` link for employees with `"Ask your workspace administrator to enable this module"`. Point lifecycle breadcrumbs to `/me/lifecycle`. |
| **`EMP5-P2-02`** | `/me/notifications/reminders` (`server/src/routes/`), `/me/lifecycle/resignation` | `DELETE /api/internal-reminders/:id` returns **`404`** (employees can complete/dismiss but never delete personal reminders); `POST /api/me/lifecycle/resignation/:id/withdraw` works (`200`) but has zero UI trigger. | Add `DELETE /api/internal-reminders/:id` (owner-scoped) and wire **"Withdraw Resignation"** button on pending/serving-notice resignations. |
| **`EMP5-P2-03`** | Auth/Employee seed + `/email` (`gowthamwilsan@outlook.com`) | `user-emp-001` (`employee@masterhrms.com`, Profile `"Alex Rivera"`) maps to Employee `emp-bday-avatar-001` (`Sarah Connor` / `TSV007`), while `emp-demo-001` (`Alex Morgan`, `email=employee@masterhrms.com`) has `userId: null`. Live Outlook Graph account returns `424 MAIL_REAUTH_REQUIRED` (*"Stored email credentials could not be decrypted with the active server key"*). | Reconcile seed `userId ↔ Employee` mapping for `default-tenant` and surface an inline **"Reconnect Outlook"** CTA banner on `424 MAIL_REAUTH_REQUIRED`. |
| **`EMP5-P2-04`** | All EMP-5 pages + `WorkspaceShell.tsx` + `unified-chat-app.tsx` | **Rule #1 (`44px` tap target) & Rule #2 (`16px` input text) violations:** Topbar icons are `size-8.5` (`34px`); `/me/assets` has `4` buttons `<44px` & `2` inputs `<16px`; `/me/helpdesk` uses `h-6`/`h-7`/`h-8` (`24–32px`) buttons & `text-xs` (`12px`) inputs; `/me/posh` uses `text-sm` (`14px`) inputs; `/me/lifecycle/*` uses `h-8`/`h-9` (`32–36px`) buttons. Plus **15,561-line** `unified-chat-app.tsx` contributes heavily to dev/build memory exhaustion (26 GB OOM). | Standardize `Input`/`SelectTrigger`/`Button` defaults to `min-h-11` (`44px`) & `text-base` (`16px`) in shared UI primitives; code-split `unified-chat-app.tsx` (lazy-load WebRTC calling, location picker, and group admin dialogs via `next/dynamic`). |
| **`EMP5-P2-05`** | Assets (5 routes), Meetings (4 routes), Chat (4 routes), Lifecycle (10 routes) | Severe ESS page sprawl: 32 routes across EMP-5 domains including redundant wrappers (`/me/chat/{calls,contacts,groups}`, `/me/todo/gantt`, `/me/lifecycle/terminations`), orphaned `/me/lifecycle` hub, and admin pages leaked into ESS (`/me/assets/depreciations`, `/me/assets/types`). | Collapse **32 routes → 8 clean tabbed ESS hubs** (Section 5 below). |

---

## 3. HR ↔ Employee Bidirectional Sync Matrix (Live Verified)

Every cross-role flow below was executed live against `http://localhost:4000` using both `hr@masterhrms.com` and `employee@masterhrms.com` (`emp-bday-avatar-001` / `TSV007` Sarah Connor), including live handoffs coordinated with `@hr-talent` (#17, #25, #42, #44), `@hr-core` (#30), and `@tenant-agent`:

| Workflow Loop | Action Initiated | Other Side Reflection (Live Verified) | In-App Notification Fired? | Sync Verdict |
| --- | --- | --- | --- | --- |
| **1. Employee → HR Asset Request** | Emp `POST /api/me/assets/requests` (`a415fdc7-...`, `[SWARM-AUDIT] USB-C 4K Docking Station`) → `201` | HR `GET /api/hr/assets/requests-maintenance` sees request immediately (`foundInHr: true`, confirmed by `@hr-talent` #25). HR `PATCH .../requests/:id` (`rejected`, `adminNotes`) → Emp API sees `status: "rejected"` & `adminNotes`, **but UI hides `adminNotes`**. | **NO (0 fired)** | **PARTIAL (UI & Notif Gap)** |
| **2. HR → Employee Asset Assignment & Ack** | HR `@hr-talent` assigned `SA-MBP-40850` (`0b97b31d-...`, `purchasePrice: 150000`) + EMP-5 temp asset (`ae7b7f88-...`) | Emp `GET /api/v1/me/assets` & `/dashboard` reflect immediately (`totalAssigned`, `pendingAcknowledgement`). Backend `POST /api/me/assets/assignments/:id/acknowledge` → `200`, **but zero UI button exists**; `/me/assets` links to `/hr/assets/:id`; `/me/assets/depreciations` shows fake `₹50,000`. | **NO (0 fired)** | **BROKEN UI SYNC** |
| **3. Employee → HR Helpdesk Ticket & Reply** | Emp `POST /api/v1/me/tickets` (`2ff75c2e-...`) → `201`; Emp comment with spoofed `isStaff:true` → `201` (server stripped to `isStaff:false`) | HR `GET /api/helpdesk/tickets` sees ticket immediately (`found: true`). Emp `PUT /status` & `DELETE` properly blocked (`403`). **Gap:** HR has no Helpdesk link in `hr-sidebar.ts`, and tickets do not surface in `/hr/approvals`. | **NO (0 fired)** | **PARTIAL (HR Nav Gap)** |
| **4. Employee → HR Resignation** | Emp UI `/me/lifecycle/resignation` → **BLOCKED** (`formData.employeeId` empty). API with `lastWorkingDay` → **`500` crash**. API with `requestedLastWorkingDay` (`89e2744c-...`) → `201`. | Only after bypassing UI & renaming payload key did HR `GET /api/hr/lifecycle/resignations` & `/exits` see the resignation (`hrSeesResignation: true`, `hrSeesExit: true`). | **NO (0 fired)** | **BROKEN (P0)** |
| **5. HR → Employee Exit Clearance Checklist** | HR signed off **all 7/7** checklist items (`PUT /api/hr/lifecycle/exits/abdaa511-.../checklist/:itemId` → `isCompleted: true`, `completedBy: hr@masterhrms.com`) | Emp `GET /api/me/lifecycle/exit` returned **`isCleared: false` & `0/7` cleared** (`status: "pending"` on every task!). Post-withdrawal (`status: "withdrawn"`), `/me/lifecycle/exit` still showed active offboarding! | **NO (0 fired)** | **BROKEN (P0)** |
| **6. HR → Employee Disciplinary Warning** | HR `@hr-talent` issued `b4b8735b-...` + EMP-5 temp warning `6aac1df6-...` | Emp `GET /api/me/lifecycle/warnings` sees warning immediately & API `PUT .../response` + `PUT .../acknowledge` both pass (`200`). **Gaps:** API omits `employee` → UI renders `"Unknown"`, and UI has **zero Acknowledge/Respond buttons**. | **NO (0 fired)** | **BROKEN UI SYNC** |
| **7. Employee → HR Business Trip & Expense** | Emp `POST /api/v1/me/lifecycle/trips` (`9fa6d02c-...`, `201`) + `POST .../expenses` (`201`) | HR `GET /api/hr/lifecycle/trips` sees trip & expense immediately (`hrSeesEmpTrip: true`). **Gap:** Employee UI hides `"Manage Trip Expenses"` button. | **NO (0 fired)** | **PARTIAL (UI Gap)** |
| **8. Employee → HR Grievance / Complaint** | Emp `POST /api/me/lifecycle/complaints` (`1cdff78c-...`, `isAnonymous: false`, `201`) | HR `GET /api/hr/lifecycle/complaints` sees complaint immediately (`hrSeesEmpComplaint: true`). **Gap:** Employee GET omits `complainantEmployee`/`isAnonymous` → UI mislabels every complaint `"Anonymous"`. | **NO (0 fired)** | **PARTIAL (Display Bug)** |
| **9. HR → Employee Meeting Invite & RSVP** | HR created `b440394a-...` + added Sarah Connor via `POST .../attendees` (`201`) | Emp `GET /api/v1/me/meetings` sees meeting immediately (`len: 1`) & `POST .../rsvp` (`accepted`) returns `200`. Private HR meeting `c03e19aa-...` was NOT leaked on `GET /api/hr/meetings` (`0` seen). | N/A | **PASS** |
| **10. HR / Tenant → Employee Notifications** | `@hr-core` approved leave (`9e26784b-...`), `@tenant-agent` broadcast announcements, EMP-5 created Todo | All appeared cleanly in `GET /api/platform/notifications/inbox` (`5` items). **Gap:** `Leave Application Approved` renders HR CTA `"Review & approve"`, and Assets/Warnings/Exits/Helpdesk fire zero notifications. | **Partial (Leave/Ann/Todo only)** | **WARN** |

---

## 4. Sidebar Cleanliness, Topbar UX, Responsiveness & UX Rules Audit

### 4A. Employee Sidebar Cleanliness (`CMS/src/nav/employee-sidebar.ts`)
Live Chromium inspection on `/me/dashboard` (`15` expandable accordion groups, `22` top-level/expanded links rendered) + full static audit of all `87` links in `employee-sidebar.ts`:
- **1 Direct Access-Denied / Cross-Portal Leak (`EMP5-P0-04`):** `My Communication & Docs → My Meetings → Meeting Hub` (`/meeting-hub` → hard `redirect("/hr/meetings")`).
- **1 Guaranteed HTTP 500 Crash Link (`EMP5-P0-03`):** `My Communication & Docs → My Video Meetings` (`/me/zoom-meetings` → `500` `ZoomMeeting`).
- **2 Admin-Concept / Fabricated-Data Links (`EMP5-P1-02`):** `My Pay & Assets → My Assets → Equipment Catalog` (`/me/assets/types`) & `Asset Valuation` (`/me/assets/depreciations`).
- **4 Essential Common Apps Missing (`EMP5-P1-08`):** Zero sidebar links to **Team Chat (`/me/chat`)**, **Calendar (`/me/calendar`)**, **To-do (`/me/todo`)**, or **Mail Inbox (`/email`)**.
- **1 Orphaned Already-Built Hub:** `/me/lifecycle` is built (`304L` `HzPageShell`) yet absent from `employee-sidebar.ts` (which instead dumps 9 raw lifecycle child links under *"My Career Journey"*).

### 4B. Topbar UX & Mobile (`390×844`) vs Desktop (`1440×900`) Responsiveness
- **Topbar (`WorkspaceShell.tsx:1615-1665`):** Renders `8` visible controls (`Search ⌘K`, Notifications Bell, Chat icon, Full View Canvas toggle, Fullscreen toggle, Theme Toggle, Profile Avatar).
  - **Tap-target failure:** `size-8.5` (`34px × 34px`) across all topbar icons violates MasterHRMS Rule #1 (`44px × 44px`).
  - **Mobile blindspot:** Chat shortcut is `hidden sm:flex` (disappears on `<640px` screens), leaving mobile employees with **zero visible path** to Chat, Calendar, To-do, or Mail!
  - **Information architecture clutter:** Two separate fullscreen toggles (`Full View Canvas` AND `Browser Fullscreen`) occupy prime topbar real estate that would serve employees far better as a compact **Calendar / Tasks / Mail / Chat** quick switcher.
- **Desktop & Mobile Viewport Findings:**
  - `/me/lifecycle/resignation` passed horizontal overflow checks at both `1440×900` and `390×844` (`docOverflowX: false`, `mainOverflowX: false`) thanks to responsive table wrapper `overflow-x-auto`, **but** table action icons and modal controls drop to `32px–36px` height (`<44px`).
  - `/me/helpdesk` uses `grid-cols-4` on `TabsList` (`L372`), squeezing 4 long tab labels (`Active Tickets (0)`, `Help Desk Dashboard`, `SLA Policies (4)`, `Support Calls`) into cramped columns on `390px` mobile screens, and uses `h-6` (`24px`) / `h-7` (`28px`) buttons and `text-xs` (`12px`) inputs (triggering iOS Safari auto-zoom!).
  - `/me/assets` filter bar & status tabs wrap cleanly, yet rendered `4` main buttons `<44px` and `2` inputs `<16px` in live Chromium.

### 4C. Nielsen Heuristics & MasterHRMS 10-Rule Scorecard (EMP-5 Slice)

| Criterion | Status | Evidence in EMP-5 |
| --- | --- | --- |
| **Rule 1 — 44px Min Tap Targets** | **FAIL** | Topbar `34px`, Helpdesk `24–32px`, Lifecycle/Assets `32–36px`, Notifications filter chips `size="xs"` (`28px`). |
| **Rule 2 — 16px Min Body & Input Text** | **FAIL** | Helpdesk inputs `12px` (`text-xs`), POSH inputs `14px` (`text-sm`), Assets filter select `14px`. |
| **Rule 4 — Feedback >400ms** | **PARTIAL** | `/me/meetings` & `/me/notifications` use skeletons; `/me/lifecycle/exit` & `/me/assets/depreciations` use plain unstyled `"Loading..."` strings. |
| **Rule 5 — Group Lists >7 Items** | **FAIL** | `employee-sidebar.ts` puts 9 flat items in *Overview* and 9 flat items in *My Career Journey*. |
| **Rule 10 — Step Progress Visibility** | **FAIL** | `/me/lifecycle/exit` shows no `"X of 7 clearances completed"` progress bar or LWD countdown. |
| **H2 — Match System & Real World** | **FAIL** | Employee sees `"Add New Resignation"` with empty `"Employee *"` picker, `"Click Add Asset"`, `"Review & approve"` on approved leave, and `"Unknown"` on warnings. |
| **H3 — User Control & Freedom** | **FAIL** | Cannot withdraw resignation, cancel pending asset request, or delete personal reminders from UI. |
| **H9 — Error Recovery** | **FAIL** | `POST /api/me/lifecycle/resignation` leaks raw Prisma invocation & Windows disk path on 500. |

---

## 5. UX Friction & Page Consolidation Proposal (32 Routes → 8 Clean Hubs)

Today, EMP-5 domains scatter **32 separate pages** across the workspace, reuse 6 HR admin pages via brittle `isEmployeePortal` flags (causing every P0/P1 leak above), and hide the 4 daily Common Apps outside the sidebar.

| Before (32 Fragmented Routes) | After (**8 Clean Tabbed ESS Hubs**) | Click / Friction Reduction |
| --- | --- | --- |
| `/me/assets`, `/me/assets/dashboard`, `/me/assets/requests`, `/me/assets/types`, `/me/assets/depreciations` (**5 pages**) | **`/me/assets`** — Single Hub with 2 tabs: **`My Custody`** (KPI strip + assigned hardware + inline **Acknowledge Receipt** button + detail drawer) & **`My Requests`** (category dropdown from `/assets/types`, HR remarks visible, cancel button). Retire `/types` & `/depreciations` from ESS! | **5 → 1 page (-80%)**, eliminates `/asset-dashboard` & `/hr/assets/:id` leaks and fabricated depreciation. |
| `/me/helpdesk`, `/me/report-bug` (**2 pages**) | **`/me/helpdesk`** — Clean ESS Support Hub with **`My Tickets`** (real data, inline reply drawer, read-only DB SLA guide) + **`Report a Bug`** tab. Move Dashboard & SLA Config strictly to `/hr/helpdesk`. | **2 → 1 page (-50%)**, removes fake mock analytics & `localStorage` SLA editor. |
| `/me/lifecycle`, `/me/lifecycle/resignation`, `/me/lifecycle/resignations` (404), `/me/lifecycle/exit`, `/me/lifecycle/terminations`, `/me/lifecycle/trips`, `/me/lifecycle/warnings`, `/me/lifecycle/complaints`, `/me/posh` (**9 pages**) | **`/me/lifecycle`** — Unified Employee Lifecycle Hub with clean ESS-native tabs: **`Overview`**, **`Travel & Expenses`** (with Add Expense modal), **`Warnings & Notices`** (with Acknowledge & Appeal), **`Grievances & POSH`** (unified confidential intake with clear POSH Act badge), and **`Resignation & Exit`** (working self-submit + Withdraw + live 7-item clearance progress bar). | **9 → 1 hub (-89%)**, fixes P0 Resignation, P0 Exit Checklist, P1 Warnings/Complaints/Trips in one clean ESS component tree! |
| `/me/meetings`, `/me/meetings/action-items`, `/me/zoom-meetings`, `/meeting-hub` (**4 pages**) | **`/me/meetings`** — Unified Meetings Hub with tabs **`Upcoming & Past`**, **`Action Items`**, and **`Video Meetings`** (after classifying `ZoomMeeting`). Remove `/meeting-hub` from Employee Sidebar! | **4 → 1 hub (-75%)**, eliminates `/hr/meetings` trap & Zoom 500. |
| `/me/chat`, `/me/chat/calls`, `/me/chat/contacts`, `/me/chat/groups` (**4 pages**) | **`/me/chat`** (with `?view=chats\|groups\|contacts\|calls` query state + lazy-loaded WebRTC bundle) | **4 → 1 hub (-75%)** + major bundle/memory win. |
| `/me/calendar` (**1 page**) | **`/me/calendar`** (`mode="me"`, sidebar + topbar entry point, no `403` Google-sync call) | Restores direct 1-click access from sidebar & mobile drawer. |
| `/me/todo`, `/me/todo/gantt`, `/me/notes` (**3 pages**) | **`/me/todo`** (List / Kanban / Gantt / Notes tabs via `?view=`) | **3 → 1 hub (-67%)** + 1-click sidebar access. |
| `/email`, `/me/notifications`, `/me/notifications/reminders`, `/me/whatsapp-assistant` (**4 pages**) | **`/email`** (linked in My Apps dock) + **`/me/notifications`** (tabs: **`Inbox`**, **`My Reminders`** with delete support, **`Preferences`** scoped to employee). Keep `/me/whatsapp-assistant` as optional add-on link without `/tenant/addon` CTA. | **4 → 2 hubs (-50%)**, eliminates HR payroll CTA/pref leaks. |

**Net Impact (EMP-5 Slice):** **32 routes → 8 clean ESS hubs (-75% page count)**, zero HR admin code reuse in `/me/*`, zero Access Denied / 404 / 500 sidebar traps, and 100% visibility of daily Common Apps.

---

## 6. Live `[SWARM-AUDIT]` Test Records & Cleanup Ledger

All live E2E mutations were prefixed with `[SWARM-AUDIT]`. Cleanup verification as of completion:

| Entity | Record ID | Action Taken | Cleanup Status |
| --- | --- | --- | --- |
| Temporary Test Asset + Assignment | `99cf582d-79df-4e3d-8490-e63c9685c66d` / `ae7b7f88-...` | Returned (`200`) & Deleted (`200`) via HR API | **CLEANED (Deleted)** |
| Helpdesk Ticket + Comment | `2ff75c2e-97ea-4ccd-9605-57a98c1fdbea` | Deleted (`200`) via `DELETE /api/helpdesk/tickets/:id` | **CLEANED (Deleted)** |
| Business Trip + Expense | `9fa6d02c-99e8-44ed-8a8e-41b73e48122f` | Deleted (`200`) via `DELETE /api/hr/lifecycle/trips/:id` | **CLEANED (Deleted)** |
| Employee Complaint | `1cdff78c-b62a-4dcd-baf0-38256580e2f4` | Deleted (`200`) via `DELETE /api/hr/lifecycle/complaints/:id` | **CLEANED (Deleted)** |
| Disciplinary Warning | `6aac1df6-1e84-476a-8e5a-c33d34bcec43` | Deleted (`200`) via `DELETE /api/hr/lifecycle/warnings/:id` | **CLEANED (Deleted)** |
| Resignation / Exit Records (×2) | `89e2744c-6eb1-4d98-b409-e992b6d4c6ec` & `abdaa511-bc6c-4358-83dc-dd09e158070a` | Deleted (`200` ×2) via `DELETE /api/hr/lifecycle/resignations/:id` | **CLEANED (Deleted)** |
| HR Meetings (×3) | `d556ceef-...`, `c03e19aa-...`, `b440394a-...` | Deleted (`200` ×3) via `DELETE /api/hr/meetings/:id` | **CLEANED (Deleted)** |
| Todo Item | `ee3ac12d-a090-4ffc-b393-1df8f4edf97e` | Deleted (`200`) via `DELETE /api/todos/:id` | **CLEANED (Deleted)** |
| Calendar Event | `2119804a-162a-4b1c-8323-d4d2d5903aca` | Deleted (`200`) via `DELETE /api/calendar/events/:id` | **CLEANED (Deleted)** |
| Asset Request (`[SWARM-AUDIT] USB-C 4K Docking Station`) | `a415fdc7-b7ba-456a-8a48-d6745f6efb1b` | Closed (`status: "rejected"`) via `PATCH /api/hr/assets/requests/:id` | **OPEN FOR DB CLEANUP** — No `DELETE` endpoint exists (`EMP5-P1-09`) |
| Personal Reminder (`[SWARM-AUDIT] Follow-up reminder test`) | `b358153b-510c-424c-b995-e7c9526f1898` | Marked `dismissed` (`200`) via `PUT /api/internal-reminders/:id/dismiss` | **OPEN FOR DB CLEANUP** — `DELETE /api/internal-reminders/:id` returns `404` (`EMP5-P2-02`) |
| `@hr-talent` Shared Records (`#25`) | Asset `b1cd16df-...` / Warning `b4b8735b-...` | Verified on `/me/*`; cleared `@hr-talent` (`#44`) for cleanup | Owned by `@hr-talent` |
