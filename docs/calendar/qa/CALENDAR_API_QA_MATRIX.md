# MasterHRMS Unified Calendar — Backend API QA Matrix

**Scope:** Every endpoint mounted under `/api/calendar`, `/api/v1/hr`, and `/api/v1/me` related to Calendar, Collaboration, Reminders, Exports, Bookings, and Conferencing.

---

## 1. Public Booking & Internal Cron Endpoints (`server/src/routes/calendar.routes.ts`)

| Endpoint | Method | Auth / Middleware | Observed Behavior | QA Status | Defects |
|---|---|---|---|---|---|
| `/api/calendar/public/bookings/:tenantId/types` | `GET` | Pre-auth public; **subject to `requireActiveSubscription` if logged in (`index.ts:749`)** | Lists tenant booking types from `Setting` JSON blob | **PARTIAL FAIL** | `CAL-DEF-006`, `CAL-DEF-018` |
| `/api/calendar/public/bookings/:tenantId/:slug` | `GET` | Pre-auth public | Returns public booking slot metadata from `Setting` JSON blob; **no Web `/book/[tenantId]/[slug]` frontend exists** | **PARTIAL FAIL** | `CAL-DEF-011`, `CAL-DEF-018` |
| `/api/calendar/public/bookings/:tenantId/:slug/book` | `POST` | Pre-auth public | Backed by in-memory `Map` lock (`tenantLocks`), **no DB lock**, **no conflict check** against `CalendarEvent`/`Meeting`, creates **no `CalendarEvent` or `Notification`** | **FAIL** | `CAL-DEF-006` |
| `/api/calendar/public/bookings/:tenantId/cancel/:cancelToken` | `POST` | Token-based public | Cancels appointment in `Setting` JSON blob | **PARTIAL FAIL** | `CAL-DEF-006` |
| `/api/calendar/reminders/process-due` | `ALL` | `evaluateInternalCronAuth` OR `requireAuth -> resolveTenantContext -> REMINDER_PROCESS_ADMIN_GUARD` | Processes due reminders using `pg_try_advisory_xact_lock`; Stage C unit/mock tests pass (`13/13`); live multi-connection DB lock UNVERIFIED (`TEST_DATABASE_URL` unset) | **IMPLEMENTED_BUT_UNVERIFIED** | `CAL-DEF-020` |

---

## 2. Core Calendar Endpoints (`/api/calendar/*`)

| Endpoint | Method | Line | Observed Behavior & Response Contract | QA Status | Defects |
|---|---|---|---|---|---|
| `/api/calendar/categories` | `GET` | `407` | Fetches categories from `Setting` JSON blob | **PASS (Read)** | Truncated at 14 on Mobile (`CAL-DEF-017`) |
| `/api/calendar/categories` | `POST` | `420` | Unlocked read-modify-write on `Setting`; no hex/color validation | **PARTIAL FAIL** | Race condition + missing hex validation (`CAL-DEF-018`) |
| `/api/calendar/categories/:id` | `PUT` | `471` | Unlocked RMW on `Setting`; no hex validation | **PARTIAL FAIL** | `CAL-DEF-018` |
| `/api/calendar/categories/:id` | `DELETE` | `519` | Unlocked RMW on `Setting` | **PARTIAL FAIL** | `CAL-DEF-018` |
| `/api/calendar/eligible-recipients` | `GET` | `555` | Queries missing employee emails using case-sensitive PostgreSQL `email: { in: emailsMissingEmp }` (`lines 616-629`) | **PARTIAL FAIL** | Case mismatch drops recipients; Mobile truncates at 12 (`CAL-DEF-017`, `CAL-DEF-020`) |
| `/api/calendar/events` | `GET` | `665` | Expands recurring masters via Stage A/B helpers; respects P0 visibility rules | **PASS (Verified via Stage A/B Vitest)** | Web/Mobile UIs ignore hydration / duplicate merged items (`CAL-DEF-012`, `CAL-DEF-016`) |
| `/api/calendar/events/:id` | `GET` | `1426` | Stage B single-event detail endpoint (`{ success, data }`) supporting canonical & `rec-*` IDs | **PASS (Unit Verified)** | Neither Web `openEventDetails` nor Mobile `calendar-event-detail.tsx` calls this endpoint (`CAL-DEF-012`, `CAL-DEF-016`) |
| `/api/calendar/events` | `POST` | `1652` | Creates event + shares + reminders; non-string `title.trim()` throws `500`; rejects `"personal"` category; `allDay` skips `endDate < startDate`; `recipientId` accepts `Employee.id` or `"all"` mismatching `User.id`; `actionUrl` hardcodes `/hr/calendar` | **FAIL** | `CAL-DEF-009`, `CAL-DEF-018` |
| `/api/calendar/events/:id` | `PUT` | `2094` | `this_occurrence` (`2461-2572`) & `this_and_following` (`2610-2678`) lack `pg_advisory_xact_lock` & TX room conflict check; `this_occurrence` omits DB `calendarEventShare`/`calendarEventReminder` & checks `wasHistorical` vs master `startDate` (`2194-2207`); `this_and_following` (`2581-2702`) orphans future exceptions | **FAIL** | `CAL-DEF-007`, `CAL-DEF-008`, `CAL-DEF-009`, `CAL-DEF-018` |
| `/api/calendar/events/:id/cancel` | `POST` | `2987` | `this_occurrence` (`3048-3121`) omits attendee notifications & exception reminder invalidation; `actionUrl` hardcodes `/hr/calendar` | **PARTIAL FAIL** | `CAL-DEF-008`, `CAL-DEF-018` |
| `/api/calendar/events/:id/rsvp` | `POST` | `3217` | `rec-*` IDs resolve to master only (`3236`), not exception; share `Employee.id` mismatch breaks RSVP; `actionUrl` hardcodes `/hr/calendar` | **FAIL** | `CAL-DEF-008`, `CAL-DEF-009` |
| `/api/calendar/events/:id` | `DELETE` | `3370` | **Ignores `recurrenceScope`** and deletes entire master series; `schema.prisma:5898` `recurringSeriesId` lacks `onDelete: Cascade` (orphans exceptions) | **FAIL** | `CAL-DEF-008` |
| `/api/calendar/events/:id/share` | `POST` | `3465` | Enforces share auth; accepts `Employee.id` or `"all"` mismatching `User.id`; Web expects flat `res?.shares` vs `{ data }` envelope | **FAIL** | `CAL-DEF-009`, `CAL-DEF-012` |
| `/api/calendar/events/:id/share/:recipientId` | `DELETE` | `3604` | Removes share | **PASS / PARTIAL** | `CAL-DEF-009` (`Employee.id` mismatch) |
| `/api/calendar/rooms` | `GET` | `3687` | Lists meeting rooms; auto-seed has concurrent P2002 unique constraint race | **PARTIAL FAIL** | `CAL-DEF-018` |
| `/api/calendar/check-conflicts` | `POST` | `3728` | Returns `{ attendeeConflicts, roomConflict }`; crashes `500` on invalid dates (`3741-3742`); ignores recurrence & `MeetingAttendee`; **Mobile expects array `conflicts`** | **FAIL** | `CAL-DEF-007`, `CAL-DEF-015` |
| `/api/calendar/recurrence/preview` | `POST` | `3756` | Previews expanded occurrences via `CalendarRecurrenceService`; `timezone`/`recurrenceUntil` lack validation | **PARTIAL FAIL** | `CAL-DEF-018` |
| `/api/calendar/events/:id/audit-logs` | `GET` | `3793` | Returns audit trail for authorized event actors | **PASS** | Verified in P0 |

---

## 3. Export, Sync, Booking Admin & Collaboration Endpoints

| Endpoint | Method | Location | Observed Behavior | QA Status | Defects |
|---|---|---|---|---|---|
| `/api/calendar/export/ics` | `GET` | `calendar.routes.ts:3946` | Calls `collectAuthorizedExportEvents` -> leaks ALL employee `WorkspaceTodo` items to Admins, omits `isExplicitlyDenied("hrm.events.view")`, omits `team` events; `CalendarExportService` lacks CR/LF stripping on `URL:`/`RRULE:`/`ORGANIZER:` | **CRITICAL FAIL** | `CAL-DEF-002`, `CAL-DEF-003` |
| `/api/calendar/export/google-csv` | `GET` | `calendar.routes.ts:3965` | Same export authorization leak; `generateGoogleCsv` lacks spreadsheet formula neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) | **CRITICAL FAIL** | `CAL-DEF-002`, `CAL-DEF-003` |
| `/api/calendar/events/:id/export/ics` | `GET` | `calendar.routes.ts:3982` | Single event ICS export; same `URL:`/`RRULE:`/`ORGANIZER:` CRLF injection risk | **FAIL** | `CAL-DEF-003` |
| `/api/calendar/google-sync` & `/status` | `POST` / `GET` | `calendar.routes.ts:4051,4055` | Hardcoded stub responses | **MISSING / STUB** | `CAL-DEF-005` |
| `/api/calendar/bookings/types(/:id)` | `GET/POST/PUT/DELETE` | `calendar.routes.ts:4076-4117` | JSON blob in `Setting` with in-memory `Map` lock | **FAIL** | `CAL-DEF-006` |
| `/api/calendar/bookings/appointments` & `/:id/cancel` | `GET` / `POST` | `calendar.routes.ts:4129,4149` | Reads/cancels JSON-blob appointments; disconnected from `CalendarEvent` & conflicts | **FAIL** | `CAL-DEF-006` |
| `/api/calendar/conferencing/providers(/:providerId)` | `GET` / `PUT` | `calendar.routes.ts:4168,4179` | Stores provider settings in `Setting` JSON blob | **PARTIAL** | `CAL-DEF-004` |
| `/api/calendar/conferencing/rooms` | `POST` | `calendar.routes.ts:4196` | **No admin guard**; returns simulated fake URLs (`provisionMeetingRoom`) | **FAIL** | `CAL-DEF-004` |
| `/api/v1/hr/calendar/events` | `GET/POST/DELETE` | `hr-collaboration.routes.ts` | `POST` validates `recipientIds` then omits them in `CalendarService.createEvent`; `DELETE` wipes full master ignoring scope | **FAIL** | `CAL-DEF-008`, `CAL-DEF-010` |
| `/api/v1/me/calendar/events` | `GET/POST/DELETE` | `me-collaboration.routes.ts` | `GET` triggers `CalendarService.getEvents` where `isAdminOrHrAdmin` derives from `actor.roles` ignoring `isHR: false`; employee feed returns up to 300 employees' DOB/joining dates/emails; `DELETE` wipes series | **FAIL** | `CAL-DEF-008`, `CAL-DEF-010`, `CAL-DEF-018` |
| `/api/v1/{me,hr}/todo/items/status` | `PATCH` | `hr-collaboration.routes.ts`, `me-collaboration.routes.ts` -> `todo.service.ts:340-360` | Mutates `workspaceTodo`/`meetingActionItem` by `{ id, tenantId }` **with ZERO user/employee ownership check** | **CRITICAL FAIL** | `CAL-DEF-001` |
| `/api/v1/hr/todo/items/:id` | `DELETE` | `hr-collaboration.routes.ts:365-373` | Hardcodes `isHR=true` permitting any `hrm.*` role user (`lines 63-67`) to delete colleagues' personal `WorkspaceTodo` items | **CRITICAL FAIL** | `CAL-DEF-001` |
