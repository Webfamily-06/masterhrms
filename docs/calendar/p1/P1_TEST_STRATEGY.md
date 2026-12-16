# MasterHRMS Calendar Module — P1 Test Strategy & Verification Plan

**Date:** 2026-12-16  
**Baseline:** `server/src/tests/calendar-p0.test.ts` (`17/17`), full `server` Vitest suite (`8/8` files, `63/63` tests), `CMS tsc --noEmit` (`0` errors)

---

## 1. Automated Test Architecture Across Workspaces

P1 will add automated regression suites across Backend (`Vitest`), Web CMS (`Playwright` / unit), and Mobile (`Jest` / RNTL + TypeScript) matching each stage of implementation.

---

## 2. Backend Vitest Suites (`server/src/tests/`)

### 2.1 Preserve Existing P0 Regression Suite (`calendar-p0.test.ts` — 17 Tests Must Stay 17/17)
- Re-run after every backend change: custom role permissions, explicit `DENY` overrides, admin lockouts, Tenant/HR Admin parity, cross-tenant IDOR blocking, public booking rate limits & tenant checks, private event & private Todo isolation, `rec-*` recurrence series safety, `CalendarSyncService` transactions, `"both"` partial delivery, Mobile `getMyMeetings()`, and zero add-on lock on Core/Booking/Conferencing + independent `google-calendar`/`outlook-calendar`/`ios-calendar` checks.

### 2.2 New Suite A: `calendar-p1-feeds.test.ts` (Canonical Feeds & Sync Integrity)
1. **Leave Deduplication:** Approve a leave via `LeaveService` (`CalendarEvent` created with `sourceModule: "hrms_leave"` + `LeaveRequest` `approved`); assert `GET /api/calendar/events`, `GET /api/hr/calendar/events`, and `GET /api/me/calendar/events` each return that leave **exactly once**.
2. **Recurrence Master Fetch & Exception Deduplication:** Seed recurring master `startDate` 60 days prior + overridden exception occurrence inside current window; assert master series expands cleanly into the window, exception appears **once** (not duplicated), expanded instances carry `organizerName` / `userPermission` / `userRsvp` / `isShared`, and contain zero `<!--META:...-->` markers.
3. **`CalendarService` Sync Domain Filtering:** Request `GET /api/hr/calendar/events?category=projects` (and `crm`, `helpdesk`); assert synced `CalendarEvent` items return cleanly (`calendar.service.ts:666` regression).
4. **Enriched `shares` & Single-Event `GET /api/calendar/events/:id`:** Assert `shares[]` includes `{ recipientName, recipientEmail, recipientAvatarUrl, permission, rsvpStatus }` via batched query; assert `GET /api/calendar/events/:id` works for both UUID and `rec-{masterId}-{ts}`, and blocks cross-tenant (`404`) or unauthorized private (`403`).
5. **`hrCollaborationRouter` Security & Date Bounds:** User with only `hrm.todo.view` does NOT gain `isHR=true` access to HR candidate interviews/onboarding/meetings; `DELETE /api/hr/calendar/events/:id` blocks deleting another user's private event; `startDate`/`endDate` > 730 days or invalid returns `400` on `/hr|me/calendar/events`.
6. **Cross-Module Share Pruning & Delete Sync:** Updating synced project task assignees removes unselected users from `CalendarEventShare`; deleting CRM deal removes linked `CalendarEvent`; emitting both Socket.IO and Pusher safely on update/sync/delete.

### 2.3 New Suite B: `calendar-p1-timezone-recurrence.test.ts` (Timezone, DST & ICS Export)
1. **DST Wall-Clock Preservation:** Expand `FREQ=WEEKLY;COUNT=6` in `America/New_York` spanning DST transition; verify UTC timestamps shift `-05:00` -> `-04:00` so wall-clock stays `09:00` on every occurrence.
2. **Canonical DST Exception Attachment:** Edit 4th post-DST occurrence -> confirm exception attaches cleanly without duplicate occurrence emission.
3. **Creator "Today" Check in `America/Los_Angeles` vs `Asia/Kolkata`:** Assert midnight boundary validation respects `effectiveTimezone`, never UTC server clock.
4. **Holiday Boundary Query (`@db.Date` + `branchIds`):** Request `/api/calendar/events` with `+05:30` window boundaries and verify exact holiday matching & employee `branchIds` filtering.
5. **`.ics` Export Timezone & All-Day `VALUE=DATE`:** Export multi-day all-day event in `"Asia/Kolkata"` and `"America/New_York"`; verify `X-WR-TIMEZONE` reflects tenant timezone (not hardcoded Kolkata) and `DTSTART;VALUE=DATE` / `DTEND;VALUE=DATE` do not shift by ±1 day.

### 2.4 New Suite C: `calendar-p1-scheduler.test.ts` (Reminder Reliability & Concurrency)
1. **Queue Starvation Fix:** Seed 75 future non-due reminders (`+10d..+20d`) + 3 immediately due reminders; run `processDueReminders()` and assert all 3 due reminders dispatch on tick 1 without starvation.
2. **Pre-Auth Internal Cron Endpoint:** `POST /api/calendar/reminders/process-due` with valid `x-internal-cron-secret` (NO `Authorization` header) returns `200` and processes both event & todo reminders; invalid secret returns `401`/`403`.
3. **`pg_try_advisory_lock` + Atomic Todo Dedupe:** Simulate concurrent ticks; verify Postgres lock/claim prevents duplicate `processDueTodoReminders()` and legacy META sends.
4. **Partial `"both"` Retry Idempotency:** Simulate attempt 1 where `in_app` succeeds and SMTP `email` throws; assert status = `"retryable_failure"`, `channelStatus.inApp = "sent"`, and on attempt 2 ONLY `email` is retried with zero duplicate `in_app` DB notifications and zero duplicate Pusher triggers. Verify partial failure across 2 email recipients tracks delivered recipient without spamming them on retry.
5. **Event Reschedule & Cancellation & Trash Todo:** Move future event `startDate` +3 days via `PUT /events/:id` and `CalendarSyncService`; assert `"dispatched"` relative reminder resets to `"pending"` with new `customScheduledAt`. Cancel `"retryable_failure"` event and assert reminder -> `"failed"`. Trash a `WorkspaceTodo` (`isTrash: true`) and confirm zero due Todo reminders fire.

---

## 3. Web CMS Verification (`CMS/`)

### 3.1 Static & Component Checks
- `cd CMS && npx tsc --noEmit` (`0` errors)
- `cd CMS && npm run build` (verify `/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar`, `/hr/meetings`, `/me/meetings`, `/book/[tenantId]/[slug]` compile cleanly with zero dynamic-route errors).

### 3.2 Browser / Playwright E2E Verification (`playwright` / Vitest DOM helpers)
1. **Timezone Spoofing Across `America/Los_Angeles` (UTC-8), `UTC`, and `Asia/Kolkata` (UTC+5:30):**
   - Launch Chromium with `TZ="Asia/Kolkata"` (early morning 01:00 IST = previous UTC day) and `TZ="America/Los_Angeles"` (late evening 20:00 PST = next UTC day): verify Month, Week, Day, and List views place events on the exact local calendar date, and multi-day events span across every covered day cell.
2. **Details Modal & UUID Regression:** Open shared event Details modal -> assert full attendee names, emails, avatars, RSVP badges render, and zero UUID strings appear.
3. **Loading, Error & 403 States:** Intercept `/api/calendar/events` with delay -> verify skeleton; intercept with HTTP 500 -> verify Retry banner; intercept with HTTP `403 RBAC_EXPLICIT_DENY` -> verify Permission Denied banner.
4. **Edit Parity & Confirm Dialog:** Open recurring/multi-day event in Edit modal -> update recurrence rule, toggle `allDay`, add end date, edit shares, cancel via custom AlertDialog (never `window.confirm()`).
5. **Cross-Module Cache Invalidation & Realtime:** Schedule meeting from Chat panel, RSVP from Mail utility panel, approve Leave -> confirm `["calendar-events"]` and `["hr-calendar-composite-events"]` refetch immediately.
6. **Public Booking Flow (`/book/[tenantId]/[slug]`):** Open unauthenticated page, select available slot, book appointment -> confirm confirmation UI + rate-limited `/public/bookings` contract.

---

## 4. Mobile App Verification (`mobile-app/`)

### 4.1 Static Checks & Component Tests
- `cd mobile-app && npm run typecheck` (track P1 modified files at `0` errors; address pre-existing `components/hr/enterprise-addon-panels.tsx(380,64)` TS1382 if in-scope).
- Unit tests for `mobile-app/utils/calendar.ts` & timezone helpers:
  - Multi-day overlap indexing `[startKey..endKey]` for 3-day leaves & midnight-crossing 22:00–02:00 meetings.
  - Offset/UTC serialization of form inputs in `America/New_York` vs `Asia/Kolkata`.
  - Deep-link mapper tests (`/hr/calendar?eventId=abc` -> `/sheets/calendar-event-detail?eventId=abc`, `/me/meetings` -> `/ess/meetings`, `/hr/calendar` -> `/apps/calendar`).
  - `getCompositeCalendarEvents` error propagation vs `ErrorState` rendering when primary fails.
- Interactive Expo / device verification checklist covering Edit recurrence scope prompt, multi-reminder editing, enriched attendee RSVP sheet, `.ics` export share, `EssMeetingsPanel` room name + RSVP + action items, and Todo due-date sync.
