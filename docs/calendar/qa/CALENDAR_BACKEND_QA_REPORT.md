# MasterHRMS Unified Calendar — Backend QA Report

**Audit Target:** `server/src/routes/calendar.routes.ts`, `hr-collaboration.routes.ts`, `me-collaboration.routes.ts`, `server/src/lib/calendar-*.ts`, `server/src/services/calendar*.ts`, `booking-conferencing.service.ts`, `todo.service.ts`, `server/prisma/schema.prisma`  
**Static & Test Verification:**
- `server` `npx tsc --noEmit`: **PASS (`0` errors)**
- `server` Vitest (`.\node_modules\.bin\vitest.cmd run --passWithNoTests --no-file-parallelism`): **PASS (`19/19` files, `97/97` tests in `19.80s`; `51/51` Calendar tests)**

---

## 1. Stage A / B / C Strengths Preserved

1. **Timezone Utility (`server/src/lib/calendar-timezone.ts`) & Recurrence (`CalendarRecurrenceService`):** Stage A DST wall-clock preservation across `America/New_York`, `America/Los_Angeles`, `Asia/Kolkata`, and `UTC` plus exception deduplication pass `13/13` Vitest assertions.
2. **Unified Feed & Single Event Lookup (`GET /api/calendar/events/:id`):** Stage B helper tests (`8/8` across 4 files) pass for single-event and occurrence lookup hydration.
3. **Scheduler Locking & Idempotency (`CalendarReminderScheduler`):** Stage C mocked tests (`13/13` across 6 files) verify locking, retry transitions, cron auth, and Todo cleanup logic at unit/mock level.

---

## 2. Critical & High-Severity Backend Findings

### P0 — Critical Security & Data Integrity
1. **`CAL-DEF-001` — Cross-User Todo IDOR & Unauthorized Deletion:**
   - `TodoService.updateTaskStatus` (`server/src/services/todo.service.ts:340-360`) queries `workspaceTodo` and `meetingActionItem` with `where: { id: sourceId, tenantId }` without enforcing `userId` or `employeeId` ownership. Any tenant user can toggle any colleague's task status via `PATCH /api/v1/me/todo/items/status`.
   - `DELETE /api/v1/hr/todo/items/:id` (`server/src/routes/hr-collaboration.routes.ts:365-373`) hardcodes `isHR=true`, allowing any user matching broad `hrm.*` role checks (`lines 63-67`) to delete colleagues' personal `WorkspaceTodo` rows.
2. **`CAL-DEF-002` — Export Privacy Leak & Authorization Bypass:**
   - `collectAuthorizedExportEvents` (`server/src/routes/calendar.routes.ts:3838-3943`) leaks **all employees' private `WorkspaceTodo` items** to Admin exports (`lines 3883-3898`).
   - Completely omits `actor.isExplicitlyDenied("hrm.events.view")`, uses unsafe `description.contains(userId)` substring matching (`line 3888`), excludes `team` visibility events, misses `[SharedWith:]` legacy shares, and omits prior recurring masters spanning the window.
3. **`CAL-DEF-003` — ICS & CSV Injection:**
   - `CalendarExportService` (`server/src/services/calendar-export.service.ts:200, 212, 217`) outputs `URL:`, `RRULE:`, and `ORGANIZER:MAILTO:` without stripping CR/LF (`\r`, `\n`), allowing arbitrary iCalendar property or `VALARM` injection.
   - `generateGoogleCsv` (`lines 300-308`) lacks formula injection neutralization for leading `=`, `+`, `-`, `@`, `\t`, `\r`.

### P1 — High Severity Bugs
4. **`CAL-DEF-004` — Simulated Conferencing & Missing Admin Guard:** `BookingConferencingService.provisionMeetingRoom` (`booking-conferencing.service.ts:1225-1287, 1321`) emits deterministic fake Zoom/Meet/Zoho/Livestorm/Whereby URLs while `POST /conferencing/rooms` (`calendar.routes.ts:4196`) lacks an admin guard.
5. **`CAL-DEF-005` — Google Sync Stubs & Missing Outlook/iOS/ICS Import:** `/google-sync` and `/google-sync/status` (`calendar.routes.ts:4050-4057`) are stubs; zero ICS import or Outlook/iOS sync routes exist.
6. **`CAL-DEF-006` — Non-Transactional Booking State:** `BookingConferencingService` stores `BookingType` and `AppointmentBooking` in two `Setting` JSON blobs with an in-memory `Map` lock (`tenantLocks`), risking lost updates and double-bookings across serverless instances; `bookAppointment` checks no `CalendarEvent`/`Meeting` conflicts and creates no `CalendarEvent` or `Notification`.
7. **`CAL-DEF-007` — Conflict Detection & Split Edit Locking Gaps:** `CalendarConflictService.checkConflicts` (`lines 54-92, 131-175`) ignores recurring series expansion and `MeetingAttendee`; `PUT /events/:id` `this_occurrence` (`2461-2572`) and `this_and_following` (`2610-2678`) skip `pg_advisory_xact_lock` and transactional room checks; `POST /check-conflicts` throws `500` on malformed dates.
8. **`CAL-DEF-008` — Recurrence Scope & Cascade Integrity:** `DELETE /events/:id` and `/v1/{hr,me}/calendar/events/:id` ignore `recurrenceScope` and wipe entire series; `schema.prisma:5898` `recurringSeriesId` lacks `onDelete: Cascade`; `PUT this_occurrence` skips share/reminder row creation and evaluates `wasHistorical` against master `startDate` (`2194-2207`); `this_and_following` orphans future exceptions; `POST /cancel` `this_occurrence` omits notifications & exception reminder cancellation; `POST /rsvp` resolves `rec-*` to master only (`3236`).
9. **`CAL-DEF-009` — Share Recipient `Employee.id` vs `User.id` Mismatch:** Accepts `Employee.id` or `"all"` (`calendar.routes.ts:1774-1788, 2267-2282, 3505-3519`), breaking `User.id`-keyed access checks, RSVP, and recipient resolution.
10. **`CAL-DEF-010` — Collaboration Auth & Explicit DENY Bugs:** `hr-collaboration.routes.ts:202-236` drops `recipientIds`; `CalendarService.getEvents` (`88-109, 725`) ignores `isHR: false` on `/me/calendar/events`; `requireCalendarAdmin` & `canUserMutateCalendarEvent` inspect only index `0` for explicit `DENY`; `hr`/`hr_manager` role parity differs between `calendar-auth.ts` and `hr-rbac.middleware.ts:13`.

### P2–P4 Backend & Database Issues
- **`CAL-DEF-018`:** Non-string `title.trim()` `500`; `"personal"` category rejected by `/api/calendar`; `allDay` skips `endDate < startDate`; `recurrenceUntil`/`timezone` unvalidated; `GET /rooms` concurrent P2002 race; hardcoded `/hr/calendar` `actionUrl`; `/me/calendar/events` employee directory data over-exposure (300 employees); global `requireActiveSubscription` fails to exempt `/api/calendar/public`.
- **`CAL-DEF-020`:** No live dual-connection DB verification of Stage C locks (`TEST_DATABASE_URL` unset); Booking types/appointments lack normalized tables; missing compound indexes; sequential N+1 recipient loops.
