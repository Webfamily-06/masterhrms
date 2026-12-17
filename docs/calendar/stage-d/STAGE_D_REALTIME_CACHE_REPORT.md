# MASTERHRMS Calendar Stage D — Realtime & Query Cache Invalidation Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/lib/socket.ts` (`1,119` LOC)
- `CMS/src/lib/leave-helpers.ts` (`152` LOC)
- `CMS/src/components/email/mail-utility-panel.tsx` (`1,444` LOC)
- `CMS/src/app/(workspace)/hr/meetings/page.tsx`
- `server/src/services/booking-conferencing.service.ts`

---

## 1. Socket.IO & Pusher Payload Reconciliation (`CMS/src/lib/socket.ts`)

Previously, `socket.ts` listened for `calendar:*` events using mismatched property keys (`eventTitle`, `sharedByName`, `responderName`, `status`, `message`) that differed from the actual server payloads (`title`, `organizer`, `attendeeName`, `rsvpStatus`, `reminderText`), emitted random `Date.now()` notification IDs without `linkTo`, and omitted Pusher tenant channel calendar bindings.

### Fixes Implemented
- **Payload Field Alignment:** Handled canonical backend fields (`title`, `organizer`, `attendeeName`, `rsvpStatus`, `reminderText`, `permission`) with legacy fallbacks.
- **Deterministic IDs & Deep Links:** Notifications now generate deterministic deduplication IDs (`reminder-{reminderId}-{occurrenceKey}`, `share-{eventId}`, `rsvp-{eventId}-{recipientId}`) and `linkTo: "/calendar?eventId=..."`.
- **Expanded Event Bindings:** Added `calendar:event-revoked`, `calendar:event-unshared`, and `calendar:deleted` on both Socket.IO and Pusher `private-user-${userId}`, plus `calendar:synced`, `calendar:deleted`, `calendar:event-updated`, `calendar:event-cancelled`, and `calendar:event-deleted` on Pusher `private-tenant-${tenantId}` with gzip payload decoding (`decodePusherPayload`).
- **Unified Query Cache Invalidation:** `invalidateCalendarQueries()` now invalidates:
  - `["calendar-events"]`
  - `["hr-calendar-composite-events"]`
  - `["hr-meetings"]`
  - `["ess-my-meetings"]`
  - `["chat-upcoming-meetings"]`
  - `["calendar-booking-appointments"]`
  - `["calendar-public-booking-slots"]`
- **Cross-Module Leave Sync:** `onLeaveUpdated` in `socket.ts` and `invalidateLeaveApplications` in `leave-helpers.ts` now invalidate `["calendar-events"]` and `["hr-calendar-composite-events"]`.
- **Booking Realtime Emission:** `BookingConferencingService` now emits non-fatal `calendar:synced` events on public confirmation and cancellation.
- **Webmail Visibility & Cache Fix (`mail-utility-panel.tsx`):** Fixed visibility `<option>` values from invalid `"shared"`/`"public"` to `"team"`/`"organization"` and added `["hr-calendar-composite-events"]` invalidation on calendar create and RSVP.
- **UTC Date-Shift Cleanup:** Removed unsafe `.toISOString().slice(0, 10)` local-Date slicing in `tasks-calendar-view.tsx`, `me/leave/team-calendar/page.tsx`, and `hr/payroll/calendar/page.tsx` in favor of timezone-aware `getDateKeyInTimeZone` / local `format(dt, "yyyy-MM-dd")`.

---

## 2. Refresh Fallback When Realtime Is Unavailable

When Socket.IO is intentionally disabled (`isSocketDisabled()`) or Pusher is unconfigured (`GET /api/pusher/config` -> `enabled: false`), TanStack Query mutations still immediately invalidate all canonical keys locally, and the workspace provides manual refetch via header/filter transitions without failing silently or showing phantom live indicators.
