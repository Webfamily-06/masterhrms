# MASTERHRMS Calendar Stage D — Master Implementation Plan

**Date:** 2026-12-16  
**Target Environment:** Local Workspace (`server/`, `CMS/`), Isolated Vitest / Node / Playwright Harnesses (No Prisma schema mutations, no remote Supabase test writes)

---

## 1. Guiding Architecture & Modularization Principles

1. **Reuse First:** Preserve P0/Stage A/B/C/Pre-Stage D foundations. Only patch backend files where critical security IDORs or runtime crashes (`assertActivePublicTenant`, `MeetingService`, `BookingConferencingService` past-slot & disabled-provider guards) block safe Stage D execution.
2. **Decompose the `UnifiedCalendarApp` Monolith (`4,082` LOC -> Clean Modular Architecture):**
   - `CMS/src/lib/calendar-helpers.ts` — canonical IANA timezone list/helpers, `CalendarEventDTO` types, recurrence builder/parser, date bucketing, conflict normalizer, share/reminder mappers, status/category helpers.
   - `CMS/src/components/calendar/calendar-grid-views.tsx` — Month (with `+N more` overflow popover), Hourly Week Timeline Grid, Hourly Day Timeline Grid, Agenda/List view, and Year Overview grid (12-month compact density view with click-to-day/month drilldown).
   - `CMS/src/components/calendar/calendar-event-modal.tsx` — Create & Edit Event modal with multi-day `startDate`/`endDate`, overnight support, IANA timezone picker, `POST /api/calendar/check-conflicts` proactive check, `POST /api/calendar/recurrence/preview` live preview, multi-reminder section, Edit-mode Share/Attendees tab (`OrganizationMemberSelector`), Room + Conferencing readiness quick provisioner (`jitsi` / configured providers with honest `PROVIDER_NOT_CONFIGURED` / `isSimulated` state), and permission-gated Conflict Override.
   - `CMS/src/components/calendar/calendar-detail-modal.tsx` — Hydrated Detail drawer/modal showing accurate visibility badge (`Private` / `Team` / `Organization`), organizer, timezone badge, conferencing link/simulated indicator, attendee RSVP list, inline RSVP controls, Share manager (`POST/DELETE .../share`), per-reminder delivery statuses/channels, Audit Trail (hidden cleanly on composite read-only items), ICS download, and 3-scope Recurrence Modal (`this_occurrence`, `this_and_following`, `entire_series` / `all_occurrences`) + `ConfirmationDialog`.
   - `CMS/src/components/calendar/unified-calendar-app.tsx` — Clean top-level workspace orchestrator (`PageHeader`, KPI/status summary if helpful, search & multi-filter toolbar: category + dynamic DB categories + `todo`, source, organizer/participant, status, visibility; mini-calendar navigator; view switcher; sync/export menu; URL `?eventId=` & `?date=` deep-link hydration; honest permission-denied & error states).
3. **Dedicated Public Booking Route:**
   - `CMS/src/app/book/[tenantId]/[slug]/page.tsx` + `CMS/src/components/calendar/public-booking-client.tsx` — clean unauthenticated public layout outside `(workspace)`, loading public booking config, date & slot picker, visitor IANA timezone selector & display conversion, validation, duplicate-submission prevention, `409`/`422`/`404`/`429` handling, booking confirmation card with cancel token workflow, and downloadable `.ics`.
4. **Meetings & Availability Management Hardening:**
   - Dedicated Employee ESS view in `CMS/src/app/(workspace)/me/meetings/page.tsx` & `me/meetings/action-items/page.tsx` (calling `/api/v1/me/meetings*`, supporting RSVP, Join URL, and Employee-scoped action item status updates) rather than blindly re-exporting HR admin views.
   - Availability & Booking Manager polish in `CMS/src/app/(workspace)/hr/meetings/page.tsx`: propagate `profile?.tenant?.timezone` (no hardcoded `"Asia/Kolkata"` fallback), show explicit `"JSON-backed (no DB unique constraint)"` scalability note / buffer rules, invalidate `["calendar-events"]` + `["hr-calendar-composite-events"]` on booking/meeting mutations, render honest conferencing readiness badges (`Live` vs `Simulated / Planned` vs `Not Configured`), and fix the 2 `<img>` lint warnings cleanly.

---

## 2. Sequenced Execution Waves

### Wave 1 — Surgical Backend Safety & Contract Fixes (Zero Schema Changes)
1. Fix `assertActivePublicTenant` in `server/src/routes/calendar.routes.ts` to query `Tenant.id` + `subscription: { select: { status: true } }` (with safe `tenant.status` fallback for unit mocks) so public booking APIs never throw `500 PrismaClientValidationError` on Postgres.
2. Harden `BookingConferencingService` (`server/src/services/booking-conferencing.service.ts`):
   - Reject past dates (`dateYmd < todayInBookingTz`) and elapsed time slots (`slotStartIso < now`) in `computeAvailableSlots` & `bookAppointment`.
   - Require `providerView.configured && providerView.enabled` (for non-Jitsi providers) in `provisionMeetingRoom` so disabled providers cannot provision links.
   - Emit non-fatal `calendar:synced` realtime event on booking creation/cancellation so open Workspace calendars refresh automatically.
3. Remediate cross-tenant IDOR & RBAC gaps in `server/src/services/meeting.service.ts`, `me-meetings.routes.ts`, and `hr-meetings.routes.ts`:
   - Scope `updateMeetingStatus`, `updateActionItemStatus` (with assignee or HR admin verification), and `respondRsvp` strictly by `tenantId`, existing meeting membership/invitation, and valid RSVP enum (`accepted | declined | tentative | pending`).
   - Fix `MeetingService.getOverview` to count `status: { in: ["not_started", "in_progress", "open"] }` cleanly.
   - Enforce explicit `DENY` checks (`actor.isExplicitlyDenied(...)`) in `hrMeetingsRouter` mutating middleware and protect employee `GET /overview`, `/rooms`, `/types`, `/:id` cleanly without breaking legitimate meeting views.
4. Update/add Vitest unit tests in `server/src/tests/` verifying every backend fix + re-run existing `server/` suite (`27+` files).

### Wave 2 — Shared Helpers, Year/Week/Day/Month/List Views & Workspace Header
1. Expand `CMS/src/lib/calendar-helpers.ts` with pure, timezone-safe helpers:
   - Year grid calendar math, Week (`startOfWeek` respecting tenant preference/Monday-Sunday) & Day 24-hour slot bucketing (all-day rail vs timed overlapping column layout).
   - Recurrence payload builder + parser supporting `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`, `INTERVAL`, `BYDAY`, `COUNT`, `UNTIL`, and scope normalization (`this_occurrence`, `this_and_following`, `entire_series` / `all_occurrences`).
   - Curated IANA timezone options list (preserving any custom tenant/event IANA zone dynamically).
   - Pure form validators (`validateCalendarEventForm`, `validatePublicBookingForm`).
2. Extract `CMS/src/components/calendar/calendar-grid-views.tsx` (responsive across desktop/tablet/mobile-web, keyboard accessible, Month `+N more` popover, hourly Week/Day grids with current-time indicator, Year overview, Agenda/List view).
3. Upgrade `UnifiedCalendarApp` header, mini-calendar, search, dynamic filters (`category` merging DB + `todo`, `source`, `status`, `visibility`, `organizer`, `attendee`), permission-aware loading/empty/`403 RBAC_EXPLICIT_DENY`/error states, and URL `?eventId=` / `?date=` deep-linking.

### Wave 3 — Event Creation/Edit, Recurrence Scopes, Reminders, Sharing & RSVP Modals
1. Build `CMS/src/components/calendar/calendar-event-modal.tsx`:
   - Separate `startDate` and `endDate` inputs (all-day multi-day and overnight events supported).
   - IANA timezone selector defaulting via `resolveEffectiveTimeZone(editingEvent?.timezone, tenantTimezone)`.
   - Proactive conflict check button + pre-submit check via `POST /api/calendar/check-conflicts` + permission-gated Conflict Override modal.
   - Live recurrence preview via `POST /api/calendar/recurrence/preview` + `INTERVAL`, `BYDAY`, `NEVER / COUNT / UNTIL` options.
   - Multi-reminder editor preserving absolute `customScheduledAt` reminders alongside relative timings and `email | in_app | both` channels.
   - Edit-mode Attendees & Sharing tab using `OrganizationMemberSelector` + live `POST/DELETE /events/:id/share`.
   - Conferencing readiness & room picker integrating `POST /api/calendar/conferencing/rooms` (honest `jitsi` vs `PROVIDER_NOT_CONFIGURED` / `isSimulated` UI, never fabricating Meet/Teams/Zoom links).
2. Build `CMS/src/components/calendar/calendar-detail-modal.tsx`:
   - Accurate visibility label (`Private` vs `Team` vs `Organization`), recurring indicator, timezone label, conferencing status, organizer identity, attendee list + RSVP badges, RSVP actions, Share management, per-reminder channel delivery states, composite read-only safeguards (no Audit Trail / Edit / Delete on Holiday/Leave/Birthday items), 3-scope Delete & Cancel & Edit `RecurrenceScopeModal` (`this_occurrence`, `this_and_following`, `entire_series`), and accessible `ConfirmationDialog` replacing all `window.confirm` calls.

### Wave 4 — Public Booking Route (`/book/[tenantId]/[slug]`) & Availability / Meetings Parity
1. Implement `CMS/src/app/book/[tenantId]/[slug]/page.tsx` + `CMS/src/components/calendar/public-booking-client.tsx` (unauthenticated public UI outside workspace shell):
   - Loads booking type details, renders available weekdays & interactive date picker, queries live slots on date change (`GET .../slots?date=YYYY-MM-DD`), converts slot preview into visitor's chosen IANA timezone cleanly while displaying host timezone clearly, validates form fields, prevents double-submission, renders confirmation card with `.ics` download + inline cancellation (`POST .../cancel/:cancelToken`), handles `404`/`409`/`422`/`429` cleanly, leaks zero internal tenant PII.
2. Upgrade `CMS/src/app/(workspace)/me/meetings/page.tsx` & `me/meetings/action-items/page.tsx` to dedicated ESS components calling `/api/v1/me/meetings*` (`GET`, `POST /:id/rsvp`, `GET /action-items`, `PATCH /action-items/:id`).
3. Polish `CMS/src/app/(workspace)/hr/meetings/page.tsx` booking/availability/conferencing manager (tenant timezone propagation, calendar cache invalidation, `<img>` lint cleanup, clear JSON-storage advisory badge).

### Wave 5 — Realtime, Cross-Module Fixes & UTC Date-Shift Cleanup
1. Fix `CMS/src/lib/socket.ts`:
   - Align `calendar:*` notification payload extraction with exact backend fields (`title`, `organizer`, `attendeeName`, `rsvpStatus`, `reminderText`).
   - Add deterministic notification IDs + deep `linkTo` URLs (`/calendar?eventId=...`).
   - Expand invalidations to `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["hr-meetings"]`, `["ess-my-meetings"]`, `["chat-upcoming-meetings"]`, `["calendar-booking-appointments"]`, and invalidate Calendar keys on `leave:updated`.
   - Fix TypeScript `any` ESLint errors in touched calendar sections.
2. Fix `CMS/src/components/email/mail-utility-panel.tsx` visibility `<option value="team">` / `"organization"` + invalidation of both `["calendar-events"]` and `["hr-calendar-composite-events"]` on Create & RSVP.
3. Update `CMS/src/lib/leave-helpers.ts` (`invalidateLeaveApplications`) to invalidate `["calendar-events"]`, `["hr-calendar-composite-events"]`, and `["me-leave-team-calendar"]`.
4. Replace UTC-shifted `.toISOString().slice(0, 10)` date formatting in `tasks-calendar-view.tsx`, `me/leave/team-calendar/page.tsx`, `hr/payroll/calendar/page.tsx`, `me/leave/applications/page.tsx`, and `me/leave/page.tsx` with timezone-safe `getDateKeyInTimeZone` / local date helpers.

### Wave 6 — Comprehensive Testing, Responsive & Accessibility Validation, & 19 Stage D Reports
1. Static checks: `npm --prefix CMS run typecheck`, `tsc -p server/tsconfig.json --noEmit`, ESLint across all touched CMS files (`0` errors, `0` new warnings), `npm --prefix CMS run build` validation.
2. Unit & Integration tests:
   - `CMS/src/tests/` (`node --test` + React component/DOM rendering & mocked API workflow tests via Vitest / jsdom or Node test harness — checking date nav, Month/Week/Day/Year/Agenda grids, timezone conversion, form validation, recurrence payload/scope, reminder preservation, sharing/RSVP, public booking validation & 409/429 errors, RBAC/composite visibility, realtime cache invalidation).
   - `server/src/tests/` full Vitest regression suite + new tests covering `assertActivePublicTenant` fix, `BookingConferencingService` past-slot & disabled-provider fixes, `MeetingService` / `me-meetings` / `hr-meetings` IDOR & DENY security fixes.
3. Role-based & UI browser validation (Playwright MCP against local mocked/isolated sessions across desktop `1440x900`, tablet `768x1024`, and mobile `390x844`, capturing screenshots cleanly without mutating remote Supabase!).
4. Generate all 19 required reports under `docs/calendar/stage-d/` strictly reflecting observed command results, test counts, screenshots, and verified findings.
