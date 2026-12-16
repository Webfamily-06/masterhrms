# MasterHRMS Calendar — Pre-Stage D Recurrence & Conflict Lifecycle Report (`CAL-DEF-007`, `CAL-DEF-008`)

**Date:** 2026-12-16  
**Status:** FIXED LOCALLY IN APPLICATION CODE (Schema-Level Cascade FK Documented as Blocked Per Policy)

---

## 1. Conflict Detection Hardening (`CAL-DEF-007`)

### Implemented Changes (`server/src/services/calendar-conflict.service.ts` & `calendar.routes.ts`)
- Added `CalendarConflictValidationError` (`400` Bad Request) in `CalendarConflictService.checkConflicts` and wired `POST /api/calendar/check-conflicts` to return `400` cleanly for invalid or inverted date ranges instead of throwing `500`.
- Expanded recurring master event series via `CalendarRecurrenceService.expandSeries` inside `CalendarConflictService` when checking attendee and room overlaps across date windows.
- Added `Meeting` and `MeetingAttendee` (`rsvpStatus: { not: "declined" }`) overlap detection so conference room and attendee conflicts account for scheduled Meetings alongside CalendarEvents.
- Added transaction-scoped `pg_advisory_xact_lock` + transactional room conflict verification inside `PUT /api/calendar/events/:id` for both `this_occurrence` and `this_and_following` split branches.

---

## 2. Recurrence Lifecycle Integrity (`CAL-DEF-008`)

### Implemented Changes (`server/src/services/calendar.service.ts`, `calendar-recurrence.service.ts`, `calendar-audit.service.ts`, `routes/calendar.routes.ts`, `routes/hr-collaboration.routes.ts`, `routes/me-collaboration.routes.ts`)
- **Scoped `DELETE` Support:** Added `recurrenceScope` (`this_occurrence`, `this_and_following`, `entire_series`) and `occurrenceDate` handling across `CalendarService.deleteEvent`, `DELETE /api/calendar/events/:id`, `DELETE /api/v1/hr/calendar/events/:id`, and `DELETE /api/v1/me/calendar/events/:id`:
  - `this_occurrence`: inserts a `"deleted"` (`<!--EXDATE:deleted-->`) occurrence exception record for that specific occurrence date; `CalendarRecurrenceService` consumes matching exception IDs and excludes deleted occurrences from expansion.
  - `this_and_following`: truncates master series `UNTIL` boundary cleanly before the split timestamp and purges future child exceptions/reminders.
  - `entire_series`: transactionally deletes child exceptions before deleting the master series record (mitigating the frozen schema constraint where `CalendarEvent.recurringSeriesId` lacks `onDelete: Cascade`).
- **Audit Actions:** Added `"OCCURRENCE_DELETE"` and `"RECURRENCE_SERIES_TRUNCATE"` to `CalendarAuditService`.
- **Exception & Split Fidelity (`PUT /events/:id`):** Fixed `wasHistorical` evaluation against the targeted occurrence timestamp rather than the master series start date; carried over relational shares & reminders to materialized `this_occurrence` exceptions; migrated future child exceptions on `this_and_following` splits.
- **`cancel` & `rsvp` on `rec-*` Occurrences:**
  - `POST /api/calendar/events/:id/cancel` invalidates reminders and dispatches participant notifications when cancelling a single recurring occurrence.
  - `POST /api/calendar/events/:id/rsvp` targets/materializes the specific occurrence on `rec-*` composite IDs rather than mutating only the master event.

---

## 3. Verification

- `server/src/tests/calendar-pre-d-recurrence.test.ts` (4 test cases) verifies:
  - `this_occurrence` delete excludes only the target occurrence without wiping the series.
  - `entire_series` delete clears child exceptions and master atomically.
  - Recurring conflict expansion catches overlapping future occurrences and `MeetingAttendee` conflicts.
  - Invalid `/check-conflicts` date input returns `400` cleanly.
