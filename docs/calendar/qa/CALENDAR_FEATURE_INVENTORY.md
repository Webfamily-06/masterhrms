# MasterHRMS Unified Calendar — Complete Feature Inventory

**Audit Baseline:** P0 + P1 Stage A + Stage B + Stage C  
**Classification Scale:**
- `IMPLEMENTED_AND_VERIFIED`: Code inspected and backed by passing automated checks.
- `IMPLEMENTED_BUT_UNVERIFIED`: Code exists, static/unit behavior partially covered, live runtime/DB unverified.
- `PARTIALLY_IMPLEMENTED`: Core path exists with functional gaps or contract mismatches across layers.
- `BROKEN`: Verified defect causes failure, wrong behavior, or security/integrity violation.
- `MISSING`: Absent from backend and/or UI despite product or baseline specification.

---

## 1. Core Calendar Views & Navigation

| Feature | Backend | Web (`CMS/`) | Mobile (`mobile-app/`) | Classification | Notes |
|---|---|---|---|---|---|
| Calendar Landing Page (`/hr/calendar`, `/me/calendar`, `/apps/calendar`) | `GET /api/calendar/events`, `GET /api/v1/{hr,me}/calendar/events` | `unified-calendar-app.tsx` | `app/apps/calendar.tsx` | `PARTIALLY_IMPLEMENTED` | Web calls `/hr/calendar/events` for employees on `/calendar` (403 swallowed); Mobile lacks deep-link mapping for `/hr/calendar` |
| Month View | `GET /events` | Month grid in `unified-calendar-app.tsx` | Month calendar grid in `calendar.tsx` | `PARTIALLY_IMPLEMENTED` | Web UTC ISO `startsWith(dayStr)` shifts dates; Mobile Jan edge weeks miss `visibleYear - 1` Dec events |
| Week View | `GET /events` | Tab in `unified-calendar-app.tsx` | None (`MISSING`) | `PARTIALLY_IMPLEMENTED` | Web lacks true hourly time-slot grid; Mobile has no Week view |
| Day / Agenda View | `GET /events` | Tab in `unified-calendar-app.tsx` | Day agenda panel | `PARTIALLY_IMPLEMENTED` | Web lacks hourly grid; both suffer timezone/midnight formatting shifts |
| List View | `GET /events` | Tab in `unified-calendar-app.tsx` | Agenda list mode | `IMPLEMENTED_BUT_UNVERIFIED` | Filterable list exists; category chips differ between Web & Mobile |
| Year View | `GET /events` | None (`MISSING` in Web) | Year view in `calendar.tsx` | `PARTIALLY_IMPLEMENTED` | Present on Mobile, missing on Web |
| Categories & Filtering | `GET/POST/PUT/DELETE /categories` | Category manager + filter bar | Horizontal category chips | `PARTIALLY_IMPLEMENTED` | Backend Setting lacks lock & hex check; Mobile truncates categories at 14 and hardcodes 11 chips missing custom/integrated sources |

---

## 2. Event Lifecycle & Recurrence

| Feature | Backend | Web (`CMS/`) | Mobile (`mobile-app/`) | Classification | Notes |
|---|---|---|---|---|---|
| Create Event | `POST /api/calendar/events`, `POST /api/v1/{hr,me}/calendar/events` | Create Modal (`unified-calendar-app.tsx`) | `calendar-event-form.tsx` | `BROKEN` / `PARTIALLY_IMPLEMENTED` | `hr-collaboration` drops `recipientIds`; `personal` category rejected by `/api/calendar`; `title.trim()` throws 500 on non-string; `allDay` skips `endDate < startDate` check |
| Single Event Detail Hydration | `GET /api/calendar/events/:id` (Stage B) | Never called (`openEventDetails` uses list cache) | Never called (`calendar-event-detail.tsx` relies on memory cache) | `BROKEN` | Cold-start deep links on Mobile fail; Web displays stale list object instead of Stage B hydrated detail |
| Edit Event (`single` / `this_occurrence` / `this_and_following` / `all`) | `PUT /api/calendar/events/:id` | Edit Modal (`unified-calendar-app.tsx`) | `calendar-event-form.tsx` | `BROKEN` | Web omits Recurrence UI & `allDay` toggle in edit & drops `recurrenceScope` on conflict override; Mobile hardcodes `this_occurrence` and hides recurrence; Backend `this_occurrence` omits DB share/reminder creation & advisory locks; `this_and_following` orphans future exceptions |
| Cancel Event | `POST /api/calendar/events/:id/cancel` | Cancel action | Cancel action | `PARTIALLY_IMPLEMENTED` | `this_occurrence` cancel omits attendee notifications and exception reminder invalidation |
| Delete Event | `DELETE /api/calendar/events/:id`, `DELETE /v1/{hr,me}/calendar/events/:id` | Delete action | Delete action | `BROKEN` | `DELETE` ignores `recurrenceScope` and wipes entire master series; `schema.prisma:5898` `recurringSeriesId` lacks `onDelete: Cascade` |
| Event Sharing (`POST`/`DELETE /share`) | `calendar.routes.ts:3465,3604` | Share picker in details modal | Recipient picker in form sheet | `BROKEN` | Backend accepts `Employee.id` vs `User.id` or `"all"`; Web checks `res?.shares` missing `{ data }` envelope and renders raw `{s.recipientId}` UUID; Mobile truncates eligible recipients at 12 without search |
| RSVP (`POST /rsvp`) | `calendar.routes.ts:3217` | RSVP buttons | RSVP controls in `calendar-event-detail.tsx` | `BROKEN` | `rec-*` virtual IDs resolve to master only; Share `Employee.id` mismatch breaks RSVP lookup |
| Recurrence Engine (DST & Exceptions) | `CalendarRecurrenceService`, `POST /recurrence/preview` | None (`MISSING` recurrence edit controls) | Create-only basic recurrence | `IMPLEMENTED_AND_VERIFIED` (Engine) / `PARTIALLY_IMPLEMENTED` (UI) | Stage A DST wall-clock preservation & exception dedup pass `13/13` Vitest; UI parity incomplete |

---

## 3. Conflict Detection, Meeting Rooms & Meetings

| Feature | Backend | Web (`CMS/`) | Mobile (`mobile-app/`) | Classification | Notes |
|---|---|---|---|---|---|
| Conflict Detection & Override | `CalendarConflictService.checkConflicts`, `POST /check-conflicts` | Conflict warning dialog | Conflict alert in `calendar-event-form.tsx` | `BROKEN` | Ignores `recurrenceRule` expansion & `MeetingAttendee`; `POST /check-conflicts` 500s on invalid dates; Mobile expects array `conflicts` instead of `{ attendeeConflicts, roomConflict }` & shows `"Schedule Anyway"` to non-admins |
| Meeting Rooms (`GET /rooms`) | `calendar.routes.ts:3687` | Room selector | Room selector | `PARTIALLY_IMPLEMENTED` | Concurrent room seed hits P2002 race; TX room checks missing on `this_occurrence` / `this_and_following` split edits |
| HR & ESS Meetings (`hr/meetings`, `me/meetings`) | Meeting routes + `CalendarService` | `hr/meetings/page.tsx`, `me/meetings/page.tsx` | `HrMeetingsPanel` (`enterprise-addon-panels.tsx`) | `BROKEN` | Mobile `enterprise-addon-panels.tsx` fails `tsc` (`TS1382`); `HrMeetingsPanel` create fails 100% with 400 (`Organizer is required.`) |

---

## 4. Reminders, Timezones & Push Notifications

| Feature | Backend | Web (`CMS/`) | Mobile (`mobile-app/`) | Classification | Notes |
|---|---|---|---|---|---|
| Reminder Scheduler & Locking | `CalendarReminderScheduler`, `ALL /reminders/process-due` | N/A (Triggered by cron/Pusher) | Push listener in `push-notifications.ts` | `IMPLEMENTED_BUT_UNVERIFIED` | Stage C Vitest (`13/13`) passes with mocks; live multi-connection Postgres advisory lock concurrency UNVERIFIED (`TEST_DATABASE_URL` unset) |
| Multi-Reminder Persistence | `CalendarEventReminder` | Reminder controls | Single reminder only in form | `PARTIALLY_IMPLEMENTED` | Mobile truncates to `reminders[0]` on edit |
| Timezone Handling | `server/src/lib/calendar-timezone.ts` | Browser TZ + IST defaults (`unified-calendar-app.tsx`) | Hardcoded `'Asia/Kolkata'` + device local `getEventDateKey` | `BROKEN` (UI) / `IMPLEMENTED_AND_VERIFIED` (Backend Lib) | Web UTC `startsWith(dayStr)` shifts dates; Mobile shifts `@db.Date` Holidays/Birthdays in UTC-negative timezones & sends offset-less timestamps |
| Push / In-App Notification Routing | Notification `actionUrl` hardcoded to `/hr/calendar` | Notification bell + Socket/Pusher | `push-notifications.ts`, `reanimated-notifications-center.tsx` | `BROKEN` | Hardcoded `/hr/calendar` 403s/breaks Employees; Mobile `/hr/calendar` -> empty `[module].tsx` & `/me/meetings` -> `+not-found` |

---

## 5. Bookings, Conferencing, Export & External Provider Add-ons

| Feature | Backend | Web (`CMS/`) | Mobile (`mobile-app/`) | Classification | Notes |
|---|---|---|---|---|---|
| Booking Types & Appointments | `BookingConferencingService` (`Setting` JSON blobs + in-memory `Map`) | Tabs in `hr/meetings/page.tsx` | None (`MISSING`) | `BROKEN` | In-memory lock loses concurrent Serverless updates; `bookAppointment` blind to `CalendarEvent`/`Meeting` conflicts & creates no `CalendarEvent`; copies raw API URL |
| Public Booking Pages | `GET/POST /api/calendar/public/bookings/...` | **No Next.js `/book/[tenantId]/[slug]` page** | N/A | `MISSING` / `BROKEN` | Global `requireActiveSubscription` also fails to exempt `/api/calendar/public` |
| Conferencing Provisioning | `BookingConferencingService.provisionMeetingRoom` | `hr/meetings/page.tsx` | None (`MISSING`) | `BROKEN` | Generates deterministic fake Zoom/Meet/Zoho/Livestorm/Whereby URLs; `POST /conferencing/rooms` lacks admin guard |
| ICS & Google CSV Export | `CalendarExportService`, `GET /export/{ics,google-csv}` | Export buttons in `unified-calendar-app.tsx` | None (`MISSING` in Mobile) | `BROKEN` (Security) | **P0 Privacy Leak (`CAL-DEF-002`)** of all private Todos to Admins; **P0 Injection (`CAL-DEF-003`)** (CRLF in ICS, CSV formulas) |
| ICS Import | None | None | None | `MISSING` | Absent across Backend, Web, and Mobile |
| External Provider Add-ons (`google-calendar`, `outlook-calendar`, `ios-calendar`) | `/google-sync` & `/google-sync/status` are **stubs**; Outlook/iOS missing | Entitlement placeholders | None (`MISSING`) | `MISSING` / `PARTIALLY_IMPLEMENTED` | Core Calendar correctly un-gated (`PlanGuard`-free), while the 3 paid add-ons are stubs or unimplemented (scheduled P2/P3 scope) |
