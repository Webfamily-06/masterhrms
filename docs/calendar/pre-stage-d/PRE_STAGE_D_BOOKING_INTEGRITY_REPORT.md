# MasterHRMS Calendar — Pre-Stage D Booking & Conferencing Integrity Report (`CAL-DEF-004`, `CAL-DEF-005`, `CAL-DEF-006`)

**Date:** 2026-12-16  
**Status:** MITIGATED & HARDENED (Schema Normalization & Live OAuth Deferred Per Policy)

---

## 1. Conferencing Guard & Simulated Provider Honesty (`CAL-DEF-004`)

- Added `CONFERENCING_ROOM_GUARD` admin/permission enforcement to `POST /api/calendar/conferencing/rooms` in `server/src/routes/calendar.routes.ts`.
- Updated `BookingConferencingService` (`server/src/services/booking-conferencing.service.ts`):
  - Only configured/live Jitsi room provisioning succeeds when credentials are absent; unconfigured external providers return explicit `422 PROVIDER_NOT_CONFIGURED` instead of silently fabricating clickable URLs.
  - Tagged provider descriptors with explicit `isSimulated` / `readiness: "live" | "planned"` metadata so clients do not misrepresent planned providers as live video provisioning.

---

## 2. Google Sync & External Sync Honesty (`CAL-DEF-005`)

- Updated `/api/calendar/google-sync` and `/api/calendar/google-sync/status` in `server/src/routes/calendar.routes.ts` to return honest deferred integration metadata (`success: false, implemented: false, deferred: true`) rather than claiming live Google OAuth synchronization.
- Full Google, Outlook, and Apple iOS OAuth bidirectional sync and `.ics` file upload parsing remain scheduled for P2/P3 add-on integration stages (respecting the three-addon architecture: `google-calendar`, `outlook-calendar`, `ios-calendar`).

---

## 3. Appointment Booking Concurrency & Calendar Lifecycle (`CAL-DEF-006`)

### Implemented Code Remediation (`BookingConferencingService`)
- Replaced process-local in-memory `Map` locking reliance with `AsyncLocalStorage`-propagated PostgreSQL transactions + `pg_advisory_xact_lock` on `PrismaBookingConferencingStore`.
- Integrated `CalendarConflictService` host availability checks and duplicate slot checks inside `bookAppointment` prior to persisting a booking.
- Automatically creates a linked `CalendarEvent` and sends host/participant `Notification` records upon booking confirmation, and updates/cancels the linked `CalendarEvent` on appointment cancellation.

### Remaining Schema-Frozen Limitation
- Because `BookingType` and `AppointmentBooking` currently persist inside two `Setting` JSON blobs and Prisma schema changes/migrations are frozen in Pre-Stage D, normalizing into dedicated relational PostgreSQL tables with database-level unique exclusion/slot constraints is documented in `PRE_STAGE_D_SCHEMA_CHANGE_PROPOSAL.md`.
- `server/src/tests/calendar-pre-d-booking.test.ts` (3 test cases) verifies host conflict rejection, linked `CalendarEvent` lifecycle, and unconfigured provider `422` enforcement.
