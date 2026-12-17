# MASTERHRMS Calendar Stage E — Master Implementation Plan

**Date:** 2026-12-17  
**Execution Principle:** Sequential, modular waves under strict Stage E governance (zero Prisma schema edits, zero remote DB test traffic, zero fabricated conferencing/sync states).

---

## Wave 1 — Foundation Utilities, API Client & Permission Hardening

1. **Extend `mobile-app/utils/calendar.ts`** (keeping all existing Pre-Stage D unit test signatures 100% compatible):
   - Curated IANA timezone catalog + `getSelectableTimeZones(preferred, tenantTz)` without hardcoding `Asia/Kolkata`.
   - Timezone-aware formatters: `formatTimeInTimeZone`, `formatTimeShort(iso, tz?)`, `getTimeHmInTimeZone`, `parseTimeMinutesInTimeZone`, `getEventDaySlotMetrics`, `formatHourLabel`.
   - Week & Year helpers: `buildWeekDays(anchorDate)` (7 days `Sun..Sat`), `buildYearMonthMiniGrid(year, events, timeZone)`.
   - Full `buildRRuleString` (`INTERVAL`, `UNTIL`, `COUNT`, `BYDAY`) + `parseRRuleInterval`, preserving existing `parseRRuleToFormState` return shape cleanly alongside full recurrence helpers.
   - Multi-reminder helpers & honest `formatReminderDeliveryDisplay` (`Scheduled`, `Delivering`, `Delivered` only when `dispatchedAt` exists, `Retrying`, `Delivery failed`).
   - Validation helpers: `validateCalendarEventDraft` (supporting multi-day & overnight spans!) & `validatePublicBookingForm`.
   - RBAC helpers: `hasElevatedCalendarAccess`, `isCalendarPermissionDenied`, `canOverrideSchedulingConflicts` (`hrm.events.manage`, manager/HR/admin — never allowing unprivileged employees to override conflicts on Create!), `isCompositeReadOnlyEvent`.
   - Clean up existing ESLint `Array<T>` warnings.
2. **Extend `mobile-app/services/hrms-api.ts`**:
   - Expand `CalendarEventRecord`, `CreateCalendarEventPayload`, `UpdateCalendarEventPayload`, and `CalendarReminderPayload` (supporting `'this_and_following' | 'entire_series' | 'all_occurrences'`, `recurrenceInterval`, `recurrenceEndType`, `recurrenceUntil`, `recurrenceCount`, `organizerName`, `organizerEmail`, `customLabel`, delivery statuses).
   - Add `checkCalendarConflicts`, `previewCalendarRecurrence`, `getConferencingProviders`, `provisionConferencingRoom`, `rsvpMyMeeting`, `getMyMeetingActionItems`, `updateMyMeetingActionItem`, `getCalendarBookingTypes`, `getCalendarBookingAppointments`, `cancelCalendarBookingAppointment`, and unauthenticated `skipAuth: true` Public Booking client methods (`getPublicBookingMetadata`, `getPublicBookingSlots`, `createPublicBooking`, `cancelPublicBooking`).
   - Harden `getCompositeCalendarEvents` so `403 RBAC_EXPLICIT_DENY` propagates rather than masking an explicit DENY with `/v1/me` fallback.

---

## Wave 2 — Calendar Architecture & All Five Views (`Month`, `Week`, `Day`, `Year`, `List`)

1. Extract reusable Calendar components under `mobile-app/components/calendar/`:
   - `calendar-types.ts` — Shared view modes (`'day' | 'week' | 'month' | 'year' | 'all'`), filter state interface, color/timezone types.
   - `calendar-views.tsx` —
     - **Month View:** Corrected Dec/Jan rolling boundary query (`Dec 20 visibleYear-1` -> `Jun 30 visibleYear+1`), weekday-aligned grid, `+N` overflow badge on cells with >3 events, selected-day bottom sheet/panel access (`+ Create on day` + all day events without truncating).
     - **Week View:** Mobile-first 7-day selector + horizontal-scroll/compact 24h hourly timeline grid, All-Day rail, timezone-aware event blocks segmented cleanly across multi-day & overnight bounds, current-time indicator, tap event -> details, tap empty hour -> quick create.
     - **Day View:** 24-hour vertical timeline with All-Day pinned band, current-time line, overnight continuations (`Day 1 22:00 -> Day 2 01:00`), and empty hour `+ Schedule` action.
     - **Year View:** 12-month compact density grid + interactive tap-to-month / date preview with year navigation boundary fix.
     - **List / Agenda View:** Timezone-formatted chronological agenda with category, organizer, room, RSVP pill, recurring badge, and load-more pagination.
   - `calendar-filter-sheet.tsx` — Searchable IANA Timezone selector modal + Filter modal (`Status`, `Source`, `Visibility`, `Organizer / Attendee`, dynamic `Category`, Reset filters).
2. Refactor `mobile-app/app/apps/calendar.tsx`:
   - Read `?eventId=` and `?date=YYYY-MM-DD` route params cleanly, hydrating cold-start deep links via `GET /api/calendar/events/:id` and opening `/sheets/calendar-event-detail` (with loading & 403/404 error toast/feedback).
   - Midnight & AppState-foreground `todayKey` refresh, offline/stale `OfflineBanner` integration, explicit `RBAC_EXPLICIT_DENY` / 403 card (`"Calendar Access Restricted"`), and Share-to-Calendar `.ics` feed export button.

---

## Wave 3 — Event Creation, Editing, Multi-Reminders, Recurrence Preview, Sharing & Details

1. **Create a modular Multi-Reminder Editor (`mobile-app/components/calendar/calendar-reminder-editor.tsx`):**
   - Supports multiple reminders per event (`reminders[]`, never capped at `reminders[0]`), Add/Remove reminder, relative presets, Custom Absolute scheduled Date + Time (`DatePickerField` + `TimePickerField`), Custom Label, and channel picker (`email`, `in_app`, `both`), while fixing Pre-Stage D's `react-hooks/set-state-in-effect` ESLint error in `calendar-event-form.tsx`.
2. **Upgrade `mobile-app/app/sheets/calendar-event-form.tsx`:**
   - Support Start Date & End Date (`minDate={startDate}`), overnight timed events (`endDate > date`), searchable IANA timezone picker, Category/Room pickers, Conferencing Quick Provisioner (`GET /conferencing/providers`, `POST /conferencing/rooms` for live `Jitsi` + honest `PROVIDER_NOT_CONFIGURED` / `Sandbox / Planned` badge — never fabricating URLs).
   - Full Recurrence editor (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`, `INTERVAL`, `BYDAY`, `Never` / `Until Date` / `Count`) + **"Preview Occurrences"** (`POST /api/calendar/recurrence/preview`) + 3-scope selector (`this_occurrence`, `this_and_following`, `entire_series`) in Edit mode surviving conflict/retry submissions.
   - Full Attendee/Share picker with search + pagination + View/Edit permission toggle.
   - Proactive **"Check Availability"** (`POST /api/calendar/check-conflicts`) + canonical permission-gated Conflict Override (`canOverrideSchedulingConflicts(user, editingEvent)`).
3. **Upgrade `mobile-app/app/sheets/calendar-event-detail.tsx`:**
   - Display full reminder list + truthful backend channel delivery badges (`Delivered` only when `dispatchedAt` confirmed), organizer identity, timezone, conferencing readiness, and attendees.
   - Add inline **Share / Revoke Recipient** controls directly in Details for owners/authorized editors.
   - Support full 3-scope recurrence actions (`this_occurrence`, `this_and_following`, `entire_series` for Edit & Delete; preserved cancel scope + optional cancel note/reason for Cancel).
   - Add `.ics` Download & Native Share (`GET /api/calendar/events/:id/export/ics` via `downloadAuthenticatedFile`), preserving composite read-only guardrails and clear 403/404 cold-link errors.

---

## Wave 4 — Meetings, ESS Action Items, Public Booking, Push Deep Links & Realtime

1. **Meetings & ESS Action Items Parity:**
   - Upgrade `EssMeetingsPanel` (`mobile-app/components/ess/ess-parity-panels.tsx`): segmented tabs (`Meetings` & `Action Items`), filter (`Upcoming`, `Past`, `Awaiting RSVP`), organizer/room/agenda/meeting link readiness badges (`Live Room Join` vs `No Conferencing Link Configured`), interactive RSVP (`Accept`, `Maybe`, `Decline` + notes -> `POST /api/v1/me/meetings/:id/rsvp`), and Action Item status transitions (`open`, `not_started`, `in_progress`, `completed` -> `PATCH /api/v1/me/meetings/action-items/:id`).
   - Upgrade `HrMeetingsPanel` (`mobile-app/components/hr/enterprise-addon-panels.tsx`): segmented view (`Meetings`, `Booking Pages`, `Conferencing Hub`), copy/open `/book/${tenantId}/${slug}` in Public Booking Mobile screen, honest readiness badges, and Calendar + ESS cache invalidation.
2. **Public Booking Screen (`mobile-app/app/book/[tenantId]/[slug].tsx` + `mobile-app/app/_layout.tsx`):**
   - Registered outside `isProtectedPrefix` so unauthenticated visitors/users can load workspace branding, pick date & live slots, switch display timezone, submit booking with duplicate-tap lock, download/share `.ics`, handle `404`/`409`/`422`/`429`/`SLOT_IN_PAST`, and cancel via token (`POST .../cancel/:cancelToken`).
3. **Push Deep Links & Cold-Start Safety (`store/app-store.ts`, `push-notifications.ts`, `_layout.tsx`):**
   - Store `pendingDeepLink` safely when notification/deep-link arrives while logged out or pre-hydration; replay once authenticated & `authContextHydrated` resolves; ensure `/calendar?eventId=...` routes to `/apps/calendar?eventId=...` and fetches detail cleanly on mount without duplicate pushes.
4. **Realtime Synchronization (`chat-realtime.ts`, `chat-realtime-provider.tsx`):**
   - Register all 10 `calendar:*` events + `leave:updated` on `SERVER_EVENTS` (both Socket.IO and Pusher `private-user-` / `private-tenant-`).
   - Invalidate `['calendar-events']`, `['calendar-composite-events']`, `['calendar-event-detail', eventId]`, `['ess-my-meetings']`, `['ess-my-action-items']`, `['hr-meetings-list']`, `['chat-upcoming-meetings']`, `['calendar-booking-appointments']`, and `['calendar-public-booking-slots']` cleanly, with `__reconnected` / `__foreground_resume` recovery when realtime is unavailable.

---

## Wave 5 — Testing, Platform Verification & All 27 Stage E Reports

1. Static validation: `npx tsc --noEmit` (`0` errors in all Stage E touched/added files), `npx eslint` on all touched/added files (`0` errors, `0` warnings).
2. Comprehensive unit, API contract, navigation, RBAC, and realtime Node tests under `mobile-app/tests/` (preserving all 13 existing tests + adding Stage E suites).
3. Platform Verification: Test Expo Web responsive rendering & interactive flows via Playwright (plus Metro/Expo bundle export validation & native Android/iOS checks if simulator/build runtime permits — accurately logging what was executed vs pending native physical device steps).
4. Author all **27 Stage E Markdown reports** under `docs/calendar/stage-e/` and deliver the Section 24 Final Execution Report.
