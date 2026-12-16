# MasterHRMS Unified Calendar — Test Case Catalog

Execution Legend:
- `PASS (Automated)` — Verified via `server` Vitest (`51/51` Calendar tests in `19/19` files, `97/97` total).
- `FAIL (Confirmed Defect)` — Confirmed failing via source audit / static / build checks with Defect ID linked.
- `PENDING_LIVE_ENV` — Requires isolated local `TEST_DATABASE_URL` and/or running authenticated Web/Mobile app (cannot hit remote Supabase).

---

## 1. Core Views & Timezone (`CAL-CORE-*`, `CAL-TZ-*`)

| Test ID | Test Scenario | Expected Outcome | QA Result | Reference |
|---|---|---|---|---|
| `CAL-CORE-001` | Employee visits `/calendar` (`unified` mode) | Zero `403` requests; shows authorized employee feed | **FAIL (Confirmed)** | `CAL-DEF-014` (`unified-calendar-app.tsx:764-766`) |
| `CAL-CORE-002` | Web Month/Week/Day bucketing across non-UTC timezones | Events placed on accurate user-TZ calendar dates | **FAIL (Confirmed)** | `CAL-DEF-013` (`startsWith(dayStr)`) |
| `CAL-CORE-003` | Mobile Jan boundary week display | Includes late Dec events from `visibleYear - 1` | **FAIL (Confirmed)** | `CAL-DEF-019` (`calendar.tsx`) |
| `CAL-TZ-001` | Backend IANA timezone normalization & DST conversion (`Asia/Kolkata`, `UTC`, `America/New_York`, `America/Los_Angeles`) | Exact wall-clock preservation across DST | **PASS (Automated)** | Stage A Vitest (`13/13`) |
| `CAL-TZ-002` | Mobile `@db.Date` Holidays/Birthdays in UTC-negative TZs | Date stays on canonical calendar day | **FAIL (Confirmed)** | `CAL-DEF-017` (`getEventDateKey`) |

---

## 2. Event Lifecycle, Recurrence & Sharing (`CAL-EVENT-*`, `CAL-REC-*`)

| Test ID | Test Scenario | Expected Outcome | QA Result | Reference |
|---|---|---|---|---|
| `CAL-EVENT-001` | Open event details (`openEventDetails` / Mobile sheet) on cold start | Calls Stage B `GET /api/calendar/events/:id` & renders attendee names | **FAIL (Confirmed)** | `CAL-DEF-012`, `CAL-DEF-016` |
| `CAL-EVENT-002` | Create event with malformed `title: 123` or `category: "personal"` | `400` on invalid type; `"personal"` accepted | **FAIL (Confirmed)** | `CAL-DEF-018` |
| `CAL-EVENT-003` | `POST /api/v1/hr/calendar/events` with `recipientIds` | Persists `CalendarEventShare` records | **FAIL (Confirmed)** | `CAL-DEF-010` (`hr-collaboration.routes.ts:202-236`) |
| `CAL-EVENT-004` | Share with `Employee.id` or view shares on Web | Resolves canonical `User.id` and displays names instead of UUIDs | **FAIL (Confirmed)** | `CAL-DEF-009`, `CAL-DEF-012` |
| `CAL-REC-001` | RRULE expansion across DST & exception deduplication | Preserves wall clock; no duplicate occurrences | **PASS (Automated)** | Stage A Vitest (`13/13`) |
| `CAL-REC-002` | `DELETE /api/calendar/events/:id` for single occurrence (`rec-*`) | Cancels/excludes target occurrence without destroying series | **FAIL (Confirmed)** | `CAL-DEF-008` (`3370-3462`) |
| `CAL-REC-003` | Edit `this_occurrence` / `this_and_following` + RSVP `rec-*` | Preserves shares, reminders, future exceptions, advisory locks, exception RSVP | **FAIL (Confirmed)** | `CAL-DEF-007`, `CAL-DEF-008` |

---

## 3. Security, RBAC, Exports & Todos (`CAL-SEC-*`, `CAL-EXPORT-*`, `CAL-TODO-*`)

| Test ID | Test Scenario | Expected Outcome | QA Result | Reference |
|---|---|---|---|---|
| `CAL-SEC-001` | Cross-tenant event isolation & P0 RBAC regression | Zero cross-tenant access (`403`/`404`) | **PASS (Automated)** | P0 Vitest (`17/17`) |
| `CAL-SEC-002` | Explicit `DENY` override in multi-rule user resolution | `DENY` at any index blocks access | **FAIL (Confirmed)** | `CAL-DEF-010` (`calendar-auth.ts:345-352,496-502`) |
| `CAL-EXPORT-001` | Admin exports `/api/calendar/export/{ics,google-csv}` | Excludes other users' private Todos & enforces `DENY` | **FAIL (Confirmed P0)** | `CAL-DEF-002` (`3838-3943`) |
| `CAL-EXPORT-002` | ICS/CSV export with CRLF / `=HYPERLINK()` payload | Strips CR/LF and neutralizes formulas | **FAIL (Confirmed P0)** | `CAL-DEF-003` |
| `CAL-TODO-001` | Employee A calls `PATCH /v1/me/todo/items/status` on Employee B's Todo | Rejected `403`/`404` | **FAIL (Confirmed P0)** | `CAL-DEF-001` (`todo.service.ts:340-360`) |
| `CAL-TODO-002` | Non-admin `hrm.*` user calls `DELETE /v1/hr/todo/items/:id` on peer Todo | Rejected `403` | **FAIL (Confirmed P0)** | `CAL-DEF-001` (`hr-collaboration.routes.ts:365-373`) |

---

## 4. Scheduler, Conflicts, Bookings, Realtime & Builds (`CAL-REM-*`, `CAL-CONF-*`, `CAL-BOOK-*`, `CAL-REALTIME-*`)

| Test ID | Test Scenario | Expected Outcome | QA Result | Reference |
|---|---|---|---|---|
| `CAL-REM-001` | Stage C scheduler locking, retry, cron auth & Todo cleanup (mocked DB) | Passes all assertions | **PASS (Automated)** | Stage C Vitest (`13/13`) |
| `CAL-REM-002` | Live multi-connection PostgreSQL advisory lock contention | Exactly one worker claims reminder | **PENDING_LIVE_ENV** | `CAL-DEF-020` (`TEST_DATABASE_URL` unset) |
| `CAL-CONF-001` | Conflict check on recurring series / `MeetingAttendee` / invalid dates | Detects series/meeting overlap; `400` on invalid date; Mobile handles `{ attendeeConflicts, roomConflict }` | **FAIL (Confirmed)** | `CAL-DEF-007`, `CAL-DEF-015` |
| `CAL-BOOK-001` | Public booking page (`/book/[tenantId]/[slug]`) & concurrent booking lock | Navigates to booking UI; DB lock prevents double-booking | **FAIL (Confirmed)** | `CAL-DEF-006`, `CAL-DEF-011` |
| `CAL-REALTIME-001` | Chat/Push/Socket realtime Calendar update & push deep links | Correct cache key invalidation & valid push navigation | **FAIL (Confirmed)** | `CAL-DEF-014`, `CAL-DEF-016` |
| `CAL-BUILD-001` | Workspace TypeScript & ESLint verification (`server`, `CMS`, `mobile-app`) | `0` errors across all 3 workspaces | **PARTIAL FAIL** | `server` tsc PASS (`0`), `CMS` tsc PASS (`0`), `CMS` ESLint FAIL (`65` issues), `mobile-app` tsc FAIL (`TS1382`) |
| `CAL-E2E-001` | Live authenticated Playwright Web & Mobile interactive walkthrough + screenshots | All views & screenshots captured cleanly | **PENDING_LIVE_ENV** | Blocked awaiting isolated local test DB |
