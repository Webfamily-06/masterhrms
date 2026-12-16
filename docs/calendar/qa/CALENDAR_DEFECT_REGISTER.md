# MasterHRMS Unified Calendar — Comprehensive Defect Register

All defects listed below were directly verified from source inspection and static/test command runs on 2026-12-16. Zero code fixes were applied during this read-only QA phase.

---

### `CAL-DEF-001`
- **Defect ID:** `CAL-DEF-001`
- **Severity:** `P0` (Critical)
- **Layer:** Backend
- **Component / Route / Screen:** `PATCH /api/v1/{me,hr}/todo/items/status`, `DELETE /api/v1/hr/todo/items/:id` (`TodoService.updateTaskStatus`)
- **Summary:** Cross-user horizontal IDOR allows any tenant user to toggle colleagues' Todo statuses; HR delete allows any `hrm.*` role user to delete peers' personal Todos.
- **Root Cause:** `TodoService.updateTaskStatus` (`server/src/services/todo.service.ts:340-360`) queries by `{ id: sourceId, tenantId }` with no `userId`/`employeeId` check; `hr-collaboration.routes.ts:365-373` hardcodes `isHR=true` alongside broad `hrm.*` checks (`lines 63-67`).
- **Reproduction Steps:** 1. Authenticate as Employee A. 2. Obtain a `workspaceTodo` or `meetingActionItem` ID belonging to Employee B in the same tenant. 3. Send `PATCH /api/v1/me/todo/items/status` with Employee B's item ID.
- **Expected Behavior:** Server returns `403 Forbidden` or `404` unless caller owns the personal Todo or is an authorized assignee/admin for a meeting action item.
- **Actual Behavior:** Item status is mutated without verifying user ownership.
- **Affected Files:** `server/src/services/todo.service.ts`, `server/src/routes/hr-collaboration.routes.ts`, `server/src/routes/me-collaboration.routes.ts`
- **Affected Roles:** Employee, Manager, HR Admin, Tenant Admin
- **Security / Data Impact:** Unauthorized modification and deletion of other employees' personal task records within the tenant.
- **Remediation Ownership:** Backend Security
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-002`
- **Defect ID:** `CAL-DEF-002`
- **Severity:** `P0` (Critical)
- **Layer:** Backend
- **Component / Route / Screen:** `GET /api/calendar/export/ics`, `GET /api/calendar/export/google-csv` (`collectAuthorizedExportEvents`)
- **Summary:** ICS/CSV export leaks all employees' private `WorkspaceTodo` items to Admin callers, ignores explicit `DENY`, omits `team` visibility, and uses unsafe string matching.
- **Root Cause:** `collectAuthorizedExportEvents` (`server/src/routes/calendar.routes.ts:3838-3943`) fetches all tenant `WorkspaceTodo` rows for admins (`lines 3883-3898`), omits `actor.isExplicitlyDenied("hrm.events.view")`, uses `description.contains(userId)` (`line 3888`), omits `meta.isTrash`/`isArchived` checks, and misses `[SharedWith:]` & prior recurring masters.
- **Reproduction Steps:** 1. Employee A creates a personal `WorkspaceTodo`. 2. HR Admin calls `GET /api/calendar/export/ics` or `/export/google-csv`. 3. Inspect downloaded file.
- **Expected Behavior:** Export contains strictly the Admin's own personal Todos plus authorized Calendar events, honoring explicit `DENY` overrides.
- **Actual Behavior:** Export contains all employees' private `WorkspaceTodo` titles/descriptions.
- **Affected Files:** `server/src/routes/calendar.routes.ts`
- **Affected Roles:** Admin, HR Admin, Employee, Explicitly Denied User
- **Security / Data Impact:** Confidentiality breach of private personal Todos and bypass of explicit `DENY` RBAC policy.
- **Remediation Ownership:** Backend Security
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-003`
- **Defect ID:** `CAL-DEF-003`
- **Severity:** `P0` (Critical)
- **Layer:** Backend
- **Component / Route / Screen:** `CalendarExportService` (`GET /export/ics`, `GET /events/:id/export/ics`, `GET /export/google-csv`)
- **Summary:** CRLF injection in ICS output (`URL:`, `RRULE:`, `ORGANIZER:MAILTO:`) and missing CSV formula injection neutralization.
- **Root Cause:** `calendar-export.service.ts:200, 212, 217, 300-308` interpolates fields without stripping `\r`/`\n` in ICS properties or prefixing/neutralizing leading `=`, `+`, `-`, `@`, `\t`, `\r` in Google CSV cells.
- **Reproduction Steps:** 1. Create an event whose title or metadata includes `=HYPERLINK(...)` or CR/LF sequences. 2. Export via `/api/calendar/export/google-csv` or `/export/ics`.
- **Expected Behavior:** CR/LF characters stripped in ICS headers/fields; CSV formula cells escaped cleanly.
- **Actual Behavior:** Unescaped CRLF and spreadsheet formula triggers emitted verbatim.
- **Affected Files:** `server/src/services/calendar-export.service.ts`
- **Affected Roles:** All exporting users / external recipients opening exports in Excel or iCalendar clients
- **Security / Data Impact:** Forged iCalendar properties/`VALARM` blocks and client-side CSV formula execution.
- **Remediation Ownership:** Backend Security
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-004`
- **Defect ID:** `CAL-DEF-004`
- **Severity:** `P1` (High)
- **Layer:** Backend
- **Component / Route / Screen:** `BookingConferencingService.provisionMeetingRoom`, `POST /api/calendar/conferencing/rooms`
- **Summary:** Conferencing provisioning returns deterministic simulated URLs and `POST /conferencing/rooms` lacks an admin guard.
- **Root Cause:** `booking-conferencing.service.ts:1225-1287, 1321` fabricates URLs for Zoom/Meet/Zoho/Livestorm/Whereby (`unified-catalog.service.ts:3878` `readiness: "planned"`); `calendar.routes.ts:4196` attaches no admin RBAC guard.
- **Reproduction Steps:** 1. Call `POST /api/calendar/conferencing/rooms` as a non-admin employee without provider credentials.
- **Expected Behavior:** Non-admin rejected `403`; real provider integration required or explicit unconfigured status returned rather than fake join URLs.
- **Actual Behavior:** Returns `200/201` with a non-functional deterministic fake URL.
- **Affected Files:** `server/src/services/booking-conferencing.service.ts`, `server/src/routes/calendar.routes.ts`, `server/src/services/unified-catalog.service.ts`
- **Affected Roles:** All authenticated tenant users, Admins
- **Security / Data Impact:** Broken conferencing links sent to attendees and unauthorized endpoint invocation.
- **Remediation Ownership:** Backend
- **Suggested Stage to Fix:** Immediate pre-Stage D (guard + honest status) / P2/P3 (real provider SDKs)

---

### `CAL-DEF-005`
- **Defect ID:** `CAL-DEF-005`
- **Severity:** `P1` (High)
- **Layer:** Backend / Web / Mobile
- **Component / Route / Screen:** `POST /api/calendar/google-sync`, `GET /api/calendar/google-sync/status`, ICS Import, Outlook/iOS Sync
- **Summary:** Google Calendar sync endpoints are hardcoded stubs; Outlook/iOS sync and ICS import do not exist.
- **Root Cause:** `calendar.routes.ts:4050-4057` contains stub handlers; P2/P3 provider adapters and ICS upload parser are unimplemented.
- **Reproduction Steps:** 1. Inspect `/api/calendar/google-sync` and search Web/Mobile for ICS import or Outlook/iOS Calendar sync.
- **Expected Behavior:** Either clearly documented P2/P3 scope or functional OAuth sync and `.ics` parser.
- **Actual Behavior:** Stub response only for Google; Outlook/iOS and ICS import absent.
- **Affected Files:** `server/src/routes/calendar.routes.ts`
- **Affected Roles:** Tenant Admin, Employee, HR Admin
- **Security / Data Impact:** External calendar add-ons cannot synchronize events yet.
- **Remediation Ownership:** Backend + Web + Mobile
- **Suggested Stage to Fix:** P2/P3

---

### `CAL-DEF-006`
- **Defect ID:** `CAL-DEF-006`
- **Severity:** `P1` (High)
- **Layer:** Backend / DB
- **Component / Route / Screen:** `BookingConferencingService` (`/api/calendar/bookings/*`, `/public/bookings/*`)
- **Summary:** Booking data stored in `Setting` JSON blobs protected only by an in-memory `Map` lock; `bookAppointment` skips calendar conflicts and creates no `CalendarEvent`.
- **Root Cause:** `booking-conferencing.service.ts:906, 925-942, 1812-1822` relies on process-local `tenantLocks` instead of normalized DB tables/transactions and omits `CalendarConflictService` & `CalendarEvent` writes.
- **Reproduction Steps:** 1. Two external users concurrently POST `/api/calendar/public/bookings/:tenantId/:slug/book` across two serverless instances, or book during an existing `CalendarEvent`/`Meeting`.
- **Expected Behavior:** Transactional DB lock prevents double-booking; existing Calendar conflicts block slot; confirmed booking inserts a `CalendarEvent` and notification.
- **Actual Behavior:** Concurrent serverless invocations race on JSON blob writes and ignore host calendar availability.
- **Affected Files:** `server/src/services/booking-conferencing.service.ts`
- **Affected Roles:** Public Clients, Host Employees, Tenant Admin
- **Security / Data Impact:** Double-booked appointments and lost booking records under concurrency.
- **Remediation Ownership:** Backend / DB
- **Suggested Stage to Fix:** Immediate pre-Stage D / P2

---

### `CAL-DEF-007`
- **Defect ID:** `CAL-DEF-007`
- **Severity:** `P1` (High)
- **Layer:** Backend
- **Component / Route / Screen:** `CalendarConflictService.checkConflicts`, `POST /api/calendar/check-conflicts`, `PUT /api/calendar/events/:id`
- **Summary:** Conflict checker ignores recurring series expansion and `MeetingAttendee`; `this_occurrence` and `this_and_following` edits skip advisory locks and TX room checks; `POST /check-conflicts` crashes `500` on invalid dates.
- **Root Cause:** `calendar-conflict.service.ts:54-92, 131-175` checks single non-recurring `CalendarEvent` bounds only; `calendar.routes.ts:2461-2572, 2610-2678` lack `pg_advisory_xact_lock` + TX room verification; `lines 3741-3742` fail to catch bad date inputs.
- **Reproduction Steps:** 1. Book room A with a recurring series or `MeetingAttendee`. 2. Call `POST /check-conflicts` for an overlapping future occurrence or pass invalid `startDate`.
- **Expected Behavior:** Recurrence occurrences and meeting attendees trigger conflict results; invalid dates return `400`; split edits serialize via advisory lock.
- **Actual Behavior:** Future recurring/meeting conflicts missed; invalid dates throw `500`.
- **Affected Files:** `server/src/services/calendar-conflict.service.ts`, `server/src/routes/calendar.routes.ts`
- **Affected Roles:** All event creators
- **Security / Data Impact:** Double-booked meeting rooms and unhandled `500` errors.
- **Remediation Ownership:** Backend
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-008`
- **Defect ID:** `CAL-DEF-008`
- **Severity:** `P1` (High)
- **Layer:** Backend / DB
- **Component / Route / Screen:** `DELETE /api/calendar/events/:id`, `DELETE /v1/{hr,me}/calendar/events/:id`, `PUT /events/:id`, `POST /cancel`, `POST /rsvp`, `schema.prisma:5898`
- **Summary:** Deleting any occurrence wipes the entire master series; `recurringSeriesId` lacks `onDelete: Cascade`; `this_and_following` & `this_occurrence` orphan exceptions, omit shares/reminders/notifications, and RSVP resolves `rec-*` to master only.
- **Root Cause:** `DELETE` routes (`3370-3462`) ignore `recurrenceScope`; `schema.prisma:5898` lacks cascade FK; `PUT this_occurrence` (`2194-2207, 2461-2572`) checks `wasHistorical` against master `startDate` & omits share/reminder DB rows; `this_and_following` (`2581-2702`) abandons future exceptions; `cancel` (`3048-3121`) skips notifications/reminders; `rsvp` (`3236`) resolves to master only.
- **Reproduction Steps:** 1. Attempt to delete or RSVP to a single occurrence of a recurring event (`rec-...`).
- **Expected Behavior:** Only the targeted occurrence is excluded/RSVP'd; splits preserve future exceptions, shares, reminders, and notifications; series delete cascades safely.
- **Actual Behavior:** Entire series is destroyed or exceptions become orphaned/desynchronized.
- **Affected Files:** `server/src/routes/calendar.routes.ts`, `server/src/routes/hr-collaboration.routes.ts`, `server/src/routes/me-collaboration.routes.ts`, `server/prisma/schema.prisma`
- **Affected Roles:** All Calendar users
- **Security / Data Impact:** Silent destruction of full team event series and stale exception notifications.
- **Remediation Ownership:** Backend / DB
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-009`
- **Defect ID:** `CAL-DEF-009`
- **Severity:** `P1` (High)
- **Layer:** Backend
- **Component / Route / Screen:** `POST /events`, `PUT /events/:id`, `POST /events/:id/share` (`calendar.routes.ts:1774-1788, 2267-2282, 3505-3519`)
- **Summary:** Share endpoints accept `Employee.id` or `"all"` in `recipientId`, breaking canonical `User.id`-keyed access control, RSVP, conflict checks, and display resolution.
- **Root Cause:** No canonical `Employee.id -> User.id` resolution/rejection before writing `CalendarEventShare.recipientId`.
- **Reproduction Steps:** 1. Submit share with an `Employee.id` or `"all"`. 2. Recipient attempts to view or RSVP.
- **Expected Behavior:** Strictly persist canonical `User.id`s (or expand `"all"` safely) and reject invalid IDs cleanly.
- **Actual Behavior:** Persists mismatched IDs causing broken permissions and `"Former Member"` fallbacks.
- **Affected Files:** `server/src/routes/calendar.routes.ts`
- **Affected Roles:** HR Admin, Manager, Employee
- **Security / Data Impact:** Shared recipients locked out of events or broken attendee RSVP tracking.
- **Remediation Ownership:** Backend
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-010`
- **Defect ID:** `CAL-DEF-010`
- **Severity:** `P1` (High)
- **Layer:** Backend
- **Component / Route / Screen:** `hr-collaboration.routes.ts:202-236`, `CalendarService.getEvents:88-109,725`, `calendar-auth.ts:345-352,496-502`
- **Summary:** `/v1/hr/calendar/events` drops `recipientIds` on create; `/v1/me/calendar/events` honors `actor.roles` ignoring `isHR: false`; `calendar-auth.ts` checks only index `0` for explicit `DENY` and lacks `hr`/`hr_manager` role parity.
- **Root Cause:** Route parameter omission (`hr-collaboration.routes.ts:202-236`), role check leakage in `CalendarService.getEvents`, and single-index array inspection `[0]` in `calendar-auth.ts`.
- **Reproduction Steps:** 1. Share via `POST /api/v1/hr/calendar/events` with `recipientIds`. 2. Assign an explicit `DENY` after index 0 and call admin calendar actions.
- **Expected Behavior:** Shares persisted; `/me/calendar/events` enforces `isHR: false`; all permission entries scanned for explicit `DENY`.
- **Actual Behavior:** Shares dropped; explicit `DENY` can be bypassed; `/me/` feed leaks HR scope to HR-role users.
- **Affected Files:** `server/src/routes/hr-collaboration.routes.ts`, `server/src/services/calendar.service.ts`, `server/src/lib/calendar-auth.ts`
- **Affected Roles:** HR Admin, HR Manager, Employee, Explicitly Denied User
- **Security / Data Impact:** Authorization bypass and silent sharing loss.
- **Remediation Ownership:** Backend Security
- **Suggested Stage to Fix:** Immediate pre-Stage D

---

### `CAL-DEF-011`
- **Defect ID:** `CAL-DEF-011`
- **Severity:** `P1` (High)
- **Layer:** Web (`CMS/`)
- **Component / Route / Screen:** `CMS/src/app/(workspace)/hr/meetings/page.tsx:1460-1461`, missing `/book/[tenantId]/[slug]` route
- **Summary:** Public booking UI page does not exist in `CMS/src/app`, and `hr/meetings` copies the raw `/api/calendar/public/bookings/...` API path.
- **Root Cause:** Missing App Router route `CMS/src/app/book/[tenantId]/[slug]/page.tsx` and hardcoded API path in copy button.
- **Reproduction Steps:** 1. Open HR Meetings -> Booking Types -> Copy Booking Link. 2. Open copied URL in browser.
- **Expected Behavior:** Opens branded public appointment scheduling wizard.
- **Actual Behavior:** Copies raw backend JSON GET route path (`/api/calendar/public/bookings/...`).
- **Affected Files:** `CMS/src/app/(workspace)/hr/meetings/page.tsx`, missing Web route
- **Affected Roles:** HR Admin, Tenant Admin, External Booking Guests
- **Security / Data Impact:** Public appointment booking feature unusable by external guests via UI.
- **Remediation Ownership:** Web / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-012`
- **Defect ID:** `CAL-DEF-012`
- **Severity:** `P1` (High)
- **Layer:** Web (`CMS/`)
- **Component / Route / Screen:** `CMS/src/components/calendar/unified-calendar-app.tsx:101-109, 1039, 1056, 1140-1166, 1289, 3258-3260`
- **Summary:** Web UI renders raw recipient UUIDs in details and CSV export, never calls `GET /api/calendar/events/:id`, and misparses `{ data }` envelope on share calls.
- **Root Cause:** UI reads list-cache payload only, formats `{s.recipientId}` directly instead of `recipientName`, and inspects `res?.shares` without `.data`.
- **Reproduction Steps:** 1. Open an event shared with colleagues and click Share or View Details or Export CSV.
- **Expected Behavior:** Hydrates full details via `GET /events/:id` and displays attendee names and avatars.
- **Actual Behavior:** Displays raw UUIDs and ignores hydrated single-event fields.
- **Affected Files:** `CMS/src/components/calendar/unified-calendar-app.tsx`
- **Affected Roles:** All Web Calendar users
- **Security / Data Impact:** Broken share UX and raw internal IDs exposed in UI/exports.
- **Remediation Ownership:** Web / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-013`
- **Defect ID:** `CAL-DEF-013`
- **Severity:** `P1` (High)
- **Layer:** Web (`CMS/`)
- **Component / Route / Screen:** `CMS/src/components/calendar/unified-calendar-app.tsx:718, 1157, 2045-2046, 2150-2151, 2246, 2254, 2902-3131, 3560-3561`
- **Summary:** UTC `startsWith(dayStr)` shifts dates across timezones; contradictory TZ labels; Edit dialog lacks recurrence & `allDay` controls; conflict override drops `recurrenceScope`.
- **Root Cause:** Naive ISO prefix bucketing instead of Stage A/P1 timezone formatting; missing Edit form state fields (`allDay`, recurrence); omitted `recurrenceScope` on override retry.
- **Reproduction Steps:** 1. View evening event in a non-UTC browser TZ or edit an event's `allDay`/recurrence/conflict override.
- **Expected Behavior:** Events bucket accurately in user/tenant timezone and edit retains recurrence scope and `allDay` controls.
- **Actual Behavior:** Events shift day cells and edit discards recurrence configuration/scope.
- **Affected Files:** `CMS/src/components/calendar/unified-calendar-app.tsx`
- **Affected Roles:** All Web Calendar users (especially international timezones)
- **Security / Data Impact:** Wrong scheduled dates shown to users and corrupted recurrence edits.
- **Remediation Ownership:** Web / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-014`
- **Defect ID:** `CAL-DEF-014`
- **Severity:** `P1` (High)
- **Layer:** Web (`CMS/`)
- **Component / Route / Screen:** `unified-calendar-app.tsx:705, 764-766, 1515-1521`, `unified-chat-app.tsx:5456`, `socket.ts:708-722`, ESLint
- **Summary:** Employee `/calendar` sends failing 403 `/hr/calendar/events` request; `isLoadingPrimary` unused; errors swallowed; read-only items show Edit/Delete to Admins; Chat/Pusher/Socket.IO realtime desync; 65 ESLint issues.
- **Root Cause:** Unconditional query trigger in `"unified"` mode, wrong React Query invalidation key in Chat, zero `calendar:*` Socket.IO bindings, missing `hr-calendar-composite-events` Pusher invalidation, unsafe `any` / hook deps.
- **Reproduction Steps:** 1. Open `/calendar` as an Employee and monitor network calls & Socket updates, or run `npx eslint` on Calendar files.
- **Expected Behavior:** Zero 403 network requests, clear loading/error states, synchronized realtime invalidation, 0 ESLint errors.
- **Actual Behavior:** Swallowed 403s, dead loading indicator, stale cache after Chat/remote changes, 65 ESLint failures (46 errors).
- **Affected Files:** `CMS/src/components/calendar/unified-calendar-app.tsx`, `CMS/src/components/chat/unified-chat-app.tsx`, `CMS/src/lib/socket.ts`, `CMS/src/app/(workspace)/hr/meetings/page.tsx`
- **Affected Roles:** Employee, Admin, Super Admin, Developers
- **Security / Data Impact:** Hidden errors, stale UI state, misleading action buttons, failing CI lint check.
- **Remediation Ownership:** Web / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-015`
- **Defect ID:** `CAL-DEF-015`
- **Severity:** `P1` (High)
- **Layer:** Mobile (`mobile-app/`)
- **Component / Route / Screen:** `components/hr/enterprise-addon-panels.tsx:31-37,380,64`, `app/sheets/calendar-event-form.tsx:234-245`
- **Summary:** Mobile TypeScript fails to compile (`TS1382`); `HrMeetingsPanel` creates fail 100% with `400`; conflict check expects wrong payload array and exposes `"Schedule Anyway"` to non-admins.
- **Root Cause:** Invalid JSX `<`/`>` syntax at line `380,64`; omitted required `organizer` field in `HrMeetingsPanel` (`lines 31-37`); client reads `res.conflicts` instead of `{ attendeeConflicts, roomConflict }`.
- **Reproduction Steps:** 1. Run `npx tsc --noEmit` in `mobile-app/`. 2. Submit meeting create in `HrMeetingsPanel` or trigger an attendee conflict in Mobile form.
- **Expected Behavior:** Clean `tsc` build, valid meeting payload, conflict warnings displayed properly with RBAC-gated override.
- **Actual Behavior:** `tsc` exits `2`, meeting creation always fails `400`, conflict UI misses `{ attendeeConflicts, roomConflict }` and triggers `403` override.
- **Affected Files:** `mobile-app/components/hr/enterprise-addon-panels.tsx`, `mobile-app/app/sheets/calendar-event-form.tsx`
- **Affected Roles:** HR Admin, Manager, Employee (Mobile)
- **Security / Data Impact:** Blocks Mobile TypeScript build and breaks meeting creation & conflict handling.
- **Remediation Ownership:** Mobile / Stage D
- **Suggested Stage to Fix:** Immediate (`TS1382` build fix) & Stage D

---

### `CAL-DEF-016`
- **Defect ID:** `CAL-DEF-016`
- **Severity:** `P1` (High)
- **Layer:** Mobile (`mobile-app/`)
- **Component / Route / Screen:** `push-notifications.ts:843-885`, `reanimated-notifications-center.tsx:190-310`, `calendar-event-detail.tsx:48-51`, `calendar-event-form.tsx:97-101`, `utils/calendar.ts:213-235`, `hrms-api.ts:1000-1020`, `calendar.tsx:955`
- **Summary:** Push notifications route to broken `/hr/calendar` & `/me/meetings`; cold-start detail/edit sheets fail without `GET /events/:id`; Projects/CRM/Helpdesk duplicate; `ErrorState` unreachable.
- **Root Cause:** Unmapped push target routes, memory-cache-only sheet hydration, inconsistent `id` vs `event-${id}` key merging, swallowed catch block in `getCompositeCalendarEvents`.
- **Reproduction Steps:** 1. Tap a Calendar or Meeting push notification from cold start, or view synced CRM/Project events in Mobile Calendar.
- **Expected Behavior:** Push deep links route cleanly and hydrate via `GET /api/calendar/events/:id`; merged external items deduplicate; network errors display `ErrorState`.
- **Actual Behavior:** Broken navigation routes, blank detail sheet on cold start, duplicate cards, unreachable `ErrorState`.
- **Affected Files:** `mobile-app/services/push-notifications.ts`, `mobile-app/components/notifications/reanimated-notifications-center.tsx`, `mobile-app/app/sheets/calendar-event-detail.tsx`, `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/utils/calendar.ts`, `mobile-app/services/hrms-api.ts`, `mobile-app/app/apps/calendar.tsx`
- **Affected Roles:** All Mobile users
- **Security / Data Impact:** Broken notification entry points, duplicate schedule items, hidden fetch errors.
- **Remediation Ownership:** Mobile / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-017`
- **Defect ID:** `CAL-DEF-017`
- **Severity:** `P1` (High)
- **Layer:** Mobile (`mobile-app/`)
- **Component / Route / Screen:** `calendar-event-form.tsx:191,205,213,310,344,679`, `utils/calendar.ts:54-60`, `calendar.tsx:55`
- **Summary:** Edit destroys secondary reminders & hides recurrence (`this_occurrence` hardcoded); hardcoded IST + offset-less dates; Holidays/Birthdays shift backwards in UTC-negative TZs; 11 hardcoded filter chips; category (14) & recipient (12) truncation.
- **Root Cause:** Partial form serialization, missing IANA device timezone detection, timezone-naive `getEventDateKey`, hardcoded static chip list & array slices.
- **Reproduction Steps:** 1. Edit a multi-reminder recurring event on Mobile, or open Holidays/Birthdays on a UTC-negative device (`America/New_York`).
- **Expected Behavior:** Full recurrence & multi-reminder fidelity preserved; device/tenant timezone used safely; `@db.Date` Holidays/Birthdays anchored cleanly; full filter/search support.
- **Actual Behavior:** Secondary reminders wiped, date keys shift -1 day in US timezones, categories & attendees truncated without search.
- **Affected Files:** `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/utils/calendar.ts`, `mobile-app/app/apps/calendar.tsx`
- **Affected Roles:** All Mobile users
- **Security / Data Impact:** Silent data loss on edit and wrong Holiday/Birthday dates internationally.
- **Remediation Ownership:** Mobile / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-018`
- **Defect ID:** `CAL-DEF-018`
- **Severity:** `P2` (Medium)
- **Layer:** Backend
- **Component / Route / Screen:** `calendar.routes.ts`, `subscription.ts:7-20`, `index.ts:749`, `me-collaboration.routes.ts`
- **Summary:** Input validation & boundary defects: non-string `title.trim()` `500`, `"personal"` category rejected, `allDay` skips `endDate < startDate`, unvalidated `timezone`/`recurrenceUntil`, `/rooms` P2002 race, category `Setting` RMW race + missing hex validation, hardcoded `/hr/calendar` notification `actionUrl`, `/me/calendar/events` employee directory over-exposure (300 records), `requireActiveSubscription` misses `/api/calendar/public`.
- **Root Cause:** Missing schema validation/guards and hardcoded notification URL constants (`2052, 2927, 3191, 3327, 3583`).
- **Reproduction Steps:** 1. POST `/api/calendar/events` with `{ title: 123 }` or `category: "personal"`; 2. Inspect `/me/calendar/events` payload or notification `actionUrl`.
- **Expected Behavior:** Proper `400` validation errors, role-appropriate `/calendar` / `/me/calendar` `actionUrl`, minimal employee birthday/anniversary projection, public route exemption.
- **Actual Behavior:** `500` crash on non-string title, valid `"personal"` category rejected, excessive employee PII in `/me` feed, `/hr/calendar` `actionUrl` sent to employees.
- **Affected Files:** `server/src/routes/calendar.routes.ts`, `server/src/index.ts`, `server/src/middleware/subscription.ts`, `server/src/services/calendar.service.ts`
- **Affected Roles:** All roles
- **Security / Data Impact:** Unnecessary PII exposure, 500 crashes on malformed inputs, broken notification links.
- **Remediation Ownership:** Backend
- **Suggested Stage to Fix:** Immediate pre-Stage D / Stage D

---

### `CAL-DEF-019`
- **Defect ID:** `CAL-DEF-019`
- **Severity:** `P2` (Medium)
- **Layer:** Web / Mobile
- **Component / Route / Screen:** `WorkspaceShell.tsx`, `mail-utility-panel.tsx:1097`, `mobile-app/app/_layout.tsx:98-107`, `calendar.tsx`
- **Summary:** Missing Web Year/hourly views & search registration (`⌘K` omits `/hr/calendar`, `isTenantAdminOnlyRoute` omits `/tenant/calendar`, dead `/apps/calendar` ref); Mail quick-event sends invalid visibility (`"shared"|"public"`); Mobile `/sheets/*` unguarded; Jan edge weeks miss `visibleYear-1`; offline writes unguarded; Mobile lacks realtime, ICS export, Week view, and Booking UI.
- **Root Cause:** Unfinished cross-platform UX parity, stale shell routes, and missing offline/sheet guards.
- **Reproduction Steps:** 1. Navigate via `⌘K` search or inspect Jan 1st week on Mobile Calendar; 2. Schedule Calendar event from Mail utility panel.
- **Expected Behavior:** Valid enum values, complete shell routing, guarded sheets, full Jan boundary lookback, offline warnings.
- **Actual Behavior:** Missing search entries, dead links, invalid visibility payload, missing cross-year Dec events in Jan week 1.
- **Affected Files:** `CMS/src/components/layout/WorkspaceShell.tsx`, `CMS/src/components/mail/mail-utility-panel.tsx`, `mobile-app/app/_layout.tsx`, `mobile-app/app/apps/calendar.tsx`
- **Affected Roles:** All Web & Mobile users
- **Security / Data Impact:** Minor route-guard gap on Mobile sheets and degraded cross-platform UX.
- **Remediation Ownership:** Web & Mobile / Stage D
- **Suggested Stage to Fix:** Stage D

---

### `CAL-DEF-020`
- **Defect ID:** `CAL-DEF-020`
- **Severity:** `P3`–`P4` (Medium / Infrastructure & DB)
- **Layer:** DB / Backend Performance & Infra
- **Component / Route / Screen:** `server/prisma/schema.prisma`, `CalendarService`, `TodoService`, `BookingConferencingService`, Stage C Live DB Suite
- **Summary:** Live dual-connection Postgres concurrency tests UNVERIFIED (`TEST_DATABASE_URL` unset); Booking types/appointments lack normalized tables; missing compound indexes; sequential N+1 recipient loops.
- **Root Cause:** Local isolated PostgreSQL test environment unconfigured (`DATABASE_URL` points to remote Supabase); JSON blob legacy design for bookings; unbatched recipient lookups.
- **Reproduction Steps:** 1. Check `$env:TEST_DATABASE_URL` and inspect `schema.prisma` indexes and `BookingConferencingService`.
- **Expected Behavior:** Isolated Postgres CI container validates `pg_try_advisory_xact_lock`; normalized booking schema; batched lookups & compound indexes.
- **Actual Behavior:** Mocked Vitest tests pass (`97/97`), but real multi-connection DB lock behavior remains unverified.
- **Affected Files:** `server/prisma/schema.prisma`, `server/src/services/calendar.service.ts`, `server/src/services/todo.service.ts`, `server/src/services/booking-conferencing.service.ts`
- **Affected Roles:** System / DevOps / High-Volume Tenants
- **Security / Data Impact:** Scalability bottleneck and unverified multi-instance DB locking behavior.
- **Remediation Ownership:** Backend / DevOps
- **Suggested Stage to Fix:** Stage D / Infrastructure Hardening
