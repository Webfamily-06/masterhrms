# MasterHRMS Unified Calendar — Recurrence & Timezone QA Report

**Audit Scope:** `server/src/lib/calendar-timezone.ts`, `CalendarRecurrenceService`, `CalendarExportService`, `BookingConferencingService`, `calendar.routes.ts` (PUT/CANCEL/RSVP/DELETE), `schema.prisma`, `unified-calendar-app.tsx`, `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/utils/calendar.ts`

---

## 1. Timezone QA Findings

### Backend (Verified Passing Stage A/B Tests)
- `calendar-timezone.ts` normalizes valid IANA timezones cleanly, handles DST transitions (`America/New_York`, `America/Los_Angeles`, `Asia/Kolkata`, `UTC`), and avoids OS-timezone leakage.
- Verified by `13/13` Stage A + Stage B timezone tests (`Vitest`).
- Minor validation gap (`CAL-DEF-018`): `POST /recurrence/preview` and event create/update endpoints lack strict rejection/validation before persisting arbitrary timezone strings or malformed `recurrenceUntil`.

### Web (`CMS/`) Timezone Failures (`CAL-DEF-013`)
1. **UTC vs Local Date Bucketing:** `unified-calendar-app.tsx:718, 2045-2046, 2150-2151, 2246, 2254` groups events using `e.startDate.startsWith(dayStr)`. Because `startDate` is serialized in UTC ISO (`...Z`), local evening/early-morning events shift onto adjacent calendar days in non-UTC timezones.
2. **Contradictory Display Formatting:** Event details format timestamps using the browser's local timezone while printing `selectedEvent.timezone` (`line 3131`) next to them.
3. **Hardcoded Defaults:** Create form defaults timezone to `"Asia/Kolkata"`.

### Mobile (`mobile-app/`) Timezone Failures (`CAL-DEF-017`)
1. **Offset-Less Timestamps + Hardcoded IST:** `calendar-event-form.tsx:310, 344` submits hardcoded `timezone: 'Asia/Kolkata'` and offset-less `${date}T${time}:00`, shifting event times depending on user/server parsing.
2. **`@db.Date` Shift in UTC-Negative Timezones:** `getEventDateKey` (`mobile-app/utils/calendar.ts:54-60`) shifts pure date values (Holidays, Birthdays) backwards by 1 day in UTC-negative timezones.

---

## 2. Recurrence Lifecycle QA Findings (`CAL-DEF-007`, `CAL-DEF-008`, `CAL-DEF-013`, `CAL-DEF-017`)

| Operation | Backend Status | Web Status | Mobile Status | Verified Defects |
|---|---|---|---|---|
| **RRULE Expansion & Exception Dedup** | **PASS** (Stage A Vitest `13/13`) | N/A | N/A | Stage A core engine verified |
| **Create Recurring Event** | **PARTIAL** | Present | Present (basic) | `allDay` skips `endDate < startDate`; `recurrenceUntil` unvalidated (`CAL-DEF-018`) |
| **Edit `this_occurrence`** | **FAIL** | Drops scope on Conflict Override | Hardcoded `this_occurrence` | Backend omits DB `calendarEventShare` / `calendarEventReminder` creation, omits `pg_advisory_xact_lock` + TX room check, and evaluates `wasHistorical` against master `startDate` (`calendar.routes.ts:2194-2207, 2461-2572`) (`CAL-DEF-007`, `CAL-DEF-008`) |
| **Edit `this_and_following`** | **FAIL** | No Recurrence UI in Edit | Hidden in Edit (`line 679`) | Backend (`2581-2702`) skips advisory lock & TX room check and **orphans future exceptions** belonging to the split series (`CAL-DEF-007`, `CAL-DEF-008`) |
| **Cancel `this_occurrence`** | **PARTIAL FAIL** | Present | Present | Backend (`3048-3121`) omits attendee notifications and leaves exception reminders active (`CAL-DEF-008`) |
| **RSVP on `rec-*` Occurrence** | **FAIL** | Affected | Affected | `POST /events/:id/rsvp` (`line 3236`) resolves `rec-*` virtual IDs to the master event only (`CAL-DEF-008`) |
| **Delete Single Occurrence vs Series** | **FAIL** | Affected | Affected | `DELETE /events/:id` (`3370-3462`), `/v1/hr/calendar/events/:id`, `/v1/me/calendar/events/:id` **ignore `recurrenceScope`** and delete the entire master series; `schema.prisma:5898` `recurringSeriesId` lacks `onDelete: Cascade` leaving orphaned exceptions (`CAL-DEF-008`) |
| **Conflict Check on Recurrence** | **FAIL** | Conflict UI ignores future occurrences | Expects wrong array shape + hides override permission | `CalendarConflictService.checkConflicts` (`lines 54-92, 131-175`) does not expand `recurrenceRule` or check `MeetingAttendee` (`CAL-DEF-007`) |
