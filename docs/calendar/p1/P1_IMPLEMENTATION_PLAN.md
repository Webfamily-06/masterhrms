# MasterHRMS Calendar Module — P1 Implementation Plan

**Date:** 2026-12-16  
**Status:** Audit & Plan Complete — **Awaiting Explicit User Approval Before Any Code Changes**  
**Scope:** Calendar Reliability, Unified Data Feeds, Timezone Correctness, Web/Mobile UX Parity, Reminder Reliability, and Cross-Module Synchronization  
**Constraints:** Local implementation only after approval; preserve all P0 security/RBAC/tenant-isolation/privacy guarantees; zero Prisma schema mutations unless strictly required (none required for P1); keep all built-in Calendar features included in every plan (`google-calendar`, `outlook-calendar`, `ios-calendar` only as external add-ons).

---

## 1. Execution Sequence & Workstreams

To avoid rework and protect P0 guarantees, P1 MUST execute in 6 sequential stages (with Web and Mobile work running after Stage B backend contracts settle):

### Stage A — Shared Timezone, Recurrence DST & Export Utilities (Backend Core)
- **Objective:** Establish single canonical IANA timezone normalization & DST-safe recurrence/export logic before changing feeds or UIs.
- **Files Owned:**
  - `server/src/lib/calendar-timezone.ts` (new, reusing verified `Intl.DateTimeFormat` math from `BookingConferencingService:748-793`)
  - `server/src/services/calendar-recurrence.service.ts` (`calculateDates` wall-clock IANA conversion + canonical exception lookup + sanitized descriptions)
  - `server/src/services/calendar-export.service.ts` (dynamic `tenant.timezone` / `event.timezone` for `X-WR-TIMEZONE` and IANA `VALUE=DATE` formatting for `allDay` events)
  - `server/src/services/booking-conferencing.service.ts` (reuse shared `calendar-timezone.ts` helpers; default `saveBookingType` timezone to `Tenant.timezone` instead of `"UTC"`)
- **P0 Invariants Protected:** Existing `parseOccurrenceReference` & `isOccurrenceInSeries` behavior preserved; stored historical DB timestamps untouched.

### Stage B — Canonical Feed Unification, Single-Event Lookup, Recipient Enrichment & Cross-Module Sync
- **Objective:** Eliminate feed duplication (`LeaveRequest` vs `hrms_leave`), recurrence bugs, `/hr|me` security/validation mismatches, raw UUID share responses, and cross-module sync orphans.
- **Files Owned:**
  - `server/src/lib/calendar-feed-helpers.ts` (new: shared date-range validation `<= 730` days, batched recipient enrichment `{ recipientName, recipientEmail, recipientAvatarUrl }`, batched organizer/holiday/leave deduplication, role-aware `actionUrl` resolver)
  - `server/src/routes/calendar.routes.ts`:
    - Fix `GET /api/calendar/events` master series fetch (`OR: [{ recurrenceRule: { not: null } }]`), avoid duplicating child exceptions, preserve enriched metadata on expanded instances, enrich `shares` with authorized recipient display fields, honor `category` filter on Holidays, check `branchIds` on Holidays, exclude `sourceModule: "hrms_leave"` duplicate when raw Leaves are projected, use `actor.isAdminOrHrAdmin` for leave visibility, use `effectiveTimezone` for "today" creation validation, batch sequential recipient/employee lookups.
    - Add `GET /api/calendar/events/:id` enforcing `canUserAccessCalendarEvent` + private isolation (needed by Mobile & deep links).
    - Fix notifications/Pusher (`masterId` instead of `rec-*`, role-aware `actionUrl`, emit Socket.IO + Pusher both, notify owner on external edit).
  - `server/src/routes/todos.routes.ts` (`parseTodoMeta` exposes `isTrash` flag accurately).
  - `server/src/services/calendar.service.ts`:
    - Enable `CalendarEvent` queries across all requested categories (`project_*`, `crm_deal`, `helpdesk_ticket`, etc.), exclude `hrms_leave` duplicate when raw `LeaveRequest` is projected, parallelize independent queries, fix Birthday/Anniversary mixed UTC/local date construction.
  - `server/src/routes/hr-collaboration.routes.ts` & `server/src/routes/me-collaboration.routes.ts`:
    - Enforce `resolveCalendarActor` (`isAdminOrHrAdmin` / `canViewAllCalendar`) instead of granting `isHR=true` to `hrm.todo.view`; apply `<= 730` day date validation; route POST/DELETE through canonical calendar validation, conflict, private-event ownership, and audit pipeline while preserving route URLs for backward compatibility.
  - `server/src/services/ecosystem/calendar-sync.service.ts` + callers (`crm.routes.ts`, `projects.routes.ts`, `projects-workspace.routes.ts`, `projects-expansion.routes.ts`, `helpdesk.routes.ts`, `leave.service.ts`):
    - Prune removed `participantUserIds` shares inside `$transaction`; enforce tenant verification in `resolveOrganizerUserId`; re-arm relative reminder on update; add missing delete/update sync hooks (`DELETE /crm/deals/:id`, Won/Lost stages, project soft-delete/archive/permanent cascade, sprint start/complete, `projects.routes.ts` CRUD, `helpdesk PUT`, `leave.service` post-commit); emit realtime `calendar:synced` / `calendar:deleted` across Socket.IO + Pusher; log structured errors instead of `.catch(() => {})`.

### Stage C — Reminder Scheduler Reliability & Serverless Cron Enablement (Zero Redis Required)
- **Objective:** Make reminders immune to queue starvation, multi-instance races, partial channel duplicates, reschedule drift, and Vercel serverless idle state.
- **Files Owned:**
  - `server/src/services/calendar-reminder.scheduler.ts`:
    - Order due queries FIFO by trigger time (`orderBy: [{ customScheduledAt: 'asc' }, { event: { startDate: 'asc' } }]`); process paginated batches with SQL `customScheduledAt` / computed cutoff; sweep stale reminders safely.
    - Wrap scheduler tick + `processDueTodoReminders` + legacy `<!--META:-->` in Postgres `pg_try_advisory_lock` + atomic Todo claim/dedupe (zero Redis).
    - Track per-channel & per-recipient completion in `channelStatus` so `"both"` partial retries never duplicate already-sent `in_app` Pusher events or `email` deliveries; format timestamps in `ev.timezone || tenant.timezone`; handle recurring occurrence reminder windows.
    - Expose richer telemetry (`processed`, `dispatched`, `retried`, `failed`, `skipped`).
  - `server/src/routes/calendar.routes.ts`:
    - Allow valid timing-safe `x-internal-cron-secret` (or Vercel `Authorization: Bearer $CRON_SECRET`) on `POST /api/calendar/reminders/process-due` BEFORE `requireAuth` (or via dedicated pre-auth internal guard inside `calendarRouter` just like `/public/bookings`), executing both `processDueReminders()` and `processDueTodoReminders()`, while still enforcing `requireAuth` + `requireCalendarAdmin` for browser/user requests.
    - Re-arm relative/shifted reminders inside `PUT /api/calendar/events/:id` when `ev.startDate` changes; transition `"retryable_failure"` on cancel.
  - `server/src/index.ts`:
    - Register `CalendarReminderScheduler` inside `ManagedSchedulerService` (avoiding double `setInterval` — single unified loop with scheduler telemetry).

### Stage D — Web CMS Calendar UX, Timezone, Public Booking Route & Cache/Realtime
- **Objective:** Fix Web grid/timezone correctness, attendee UUID rendering, Edit/Details UX, loading/error/403 states, and cross-module cache/realtime synchronization.
- **Files Owned:**
  - `CMS/src/lib/calendar-timezone.ts` (new: browser + tenant timezone helper, local/IANA `YYYY-MM-DD` conversion, multi-day overlap predicate, timezone-safe `.ics` fallback).
  - `CMS/src/lib/calendar-query-utils.ts` (new: shared `CALENDAR_QUERY_KEYS` & `invalidateCalendarQueries(qc)` invalidating `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["hr-meetings"]`, `["chat-upcoming-meetings"]`).
  - `CMS/src/components/calendar/unified-calendar-app.tsx`:
    - Fix Month/Week/Day UTC `startsWith(dayStr)` bug & support multi-day/midnight spanning; add `+N more` Month overflow popover; add Year view & Week/Day hourly timeline.
    - Replace hardcoded `"Asia/Kolkata"` with resolved tenant/browser IANA timezone & curated IANA `<Select>`.
    - Fix Details modal raw `{s.recipientId}` -> avatar + `recipientName` + `recipientEmail` + RSVP status; fix subtitle (`Team` / `Organization` / `Private`); hide Audit Trail on composite projected items.
    - Add Start Date + End Date, `allDay` toggle, Recurrence editor (frequency/interval/weekdays/count/until), and Share tab in Edit modal; allow overnight events (`endDateTime > startDateTime`).
    - Populate sidebar category filters dynamically from `dbCategories` + `"todo"`; replace `window.confirm()` with AlertDialog; surface loading skeleton, API error retry banner, and HTTP 403 `RBAC_EXPLICIT_DENY` state.
  - `CMS/src/app/book/[tenantId]/[slug]/page.tsx` (new public booking UI calling existing `/api/calendar/public/bookings/:tenantId/:slug` + `POST .../book` & `.../cancel`) and update copy link in `CMS/src/app/(workspace)/hr/meetings/page.tsx:1460`.
  - Cross-module fixes:
    - `CMS/src/lib/socket.ts` (add `calendar:*` Socket.IO listeners, invalidate `["hr-calendar-composite-events"]`, use deterministic notification IDs, invalidate Calendar on `leave:updated`).
    - `CMS/src/components/chat/unified-chat-app.tsx:5456` (`["calendar", "events"]` -> `invalidateCalendarQueries`).
    - `CMS/src/components/email/mail-utility-panel.tsx` (fix `visibility: "team"|"organization"|"private"`, local datetime fallback, invalidate calendar + composite on RSVP & Create).
    - `CMS/src/app/(workspace)/me/leave/**` & `CMS/src/components/projects-addon/**` & `CMS/src/app/(workspace)/hr/meetings/page.tsx` (call `invalidateCalendarQueries` on mutations).
    - Fix `toISOString().slice(0, 10)` in `tasks-calendar-view.tsx`, `me/leave/team-calendar/page.tsx`, `hr/payroll/calendar/page.tsx`, `chat-power-tools.tsx`.

### Stage E — Mobile App Calendar Parity, Timezone & Deep Links
- **Objective:** Achieve functional parity with Web on core Calendar workflows, fix Mobile timezone/multi-day bucketing, unreachable `ErrorState`, and broken deep links.
- **Files Owned:**
  - `mobile-app/utils/calendar.ts` (add resolved device/tenant IANA timezone helper, multi-day `[startKey..endKey]` expansion helper, offset-aware ISO builder matching event/device timezone).
  - `mobile-app/services/hrms-api.ts`:
    - Fix `getCompositeCalendarEvents` error propagation (separate auth fallback vs genuine network/500 failure so `ErrorState` triggers accurately).
    - Add `getCalendarEventById(id)`, `checkCalendarConflicts(payload)`, `previewRecurrence(payload)`, `exportCalendarEventIcs(id)`, `rsvpMeeting(id, status)`, `getMyMeetingActionItems()`, `toggleMeetingActionItem(id)`.
  - `mobile-app/app/apps/calendar.tsx`:
    - Expand `eventsByDateKey` / `eventsByMonthKey` / `yearEvents` across multi-day `endDate`; fix Jan leading-week window; refresh `today` across midnight; merge dynamic `/api/calendar/categories` into chips; add Week timeline view toggle & status/source filters; fix `ErrorState` detection.
  - `mobile-app/app/sheets/calendar-event-form.tsx`:
    - Replace hardcoded `'Asia/Kolkata'` & naive `T00:00:00` with resolved IANA timezone & explicit offset/UTC conversion.
    - Enable Start Date + End Date (multi-day & overnight), Edit-mode recurrence editing + `'until'` end date, Recurrence Scope selector (`this_occurrence` / `this_and_following` / `all_occurrences`), multiple reminders + custom time, full server-backed `?q=` recipient search (remove `.slice(0, 12)` truncation), dynamic categories + Create Category sheet, and proactive `checkCalendarConflicts` pre-check.
  - `mobile-app/app/sheets/calendar-event-detail.tsx`:
    - Load from `getSelectedCalendarEventCache()` OR query cache OR `GET /api/calendar/events/:id` (so cold-start deep links always work).
    - Render enriched attendee `shares` list with RSVP statuses & owner Share/Revoke controls; prompt for Recurrence Scope on cancel/delete; wire `.ics` share (`expo-file-system` / `expo-sharing` / Share API using Core `/api/calendar/events/:id/export/ics` — ungated!).
  - Cross-module & Deep Links:
    - `mobile-app/services/push-notifications.ts` & `mobile-app/components/notifications/reanimated-notifications-center.tsx`: map `/hr/calendar`, `/me/calendar`, `/calendar` (`?eventId=...`) -> `/apps/calendar` / `/sheets/calendar-event-detail`, and `/me/meetings` / `/hr/meetings/action-items` -> `/ess/meetings`.
    - `mobile-app/components/ess/ess-parity-panels.tsx` (`m.room?.name`, Join URL, meeting RSVP, action items); `mobile-app/utils/ess/helpers.ts` (`formatShortDate` timezone fix); `mobile-app/app/apps/todo.tsx` (due date picker); invalidate `['calendar-events']` + `['calendar-composite-events']` across `apply-leave.tsx`, `requests/index.tsx`, `todo.tsx`, `tasks.tsx`, `reminders.tsx`, `chat/power-tools.tsx`, `chat-realtime-provider.tsx`, `hr-deck.tsx`, `enterprise-addon-panels.tsx`.
    - *(Note on `mobile-app/components/hr/enterprise-addon-panels.tsx:380`: resolve pre-existing `TS1382` if touching HR Meetings panel or report for approval.)*

### Stage F — Automated Verification & Regression Certification
- Expand `server/src/tests/` with P1 suites (`calendar-p1-feeds.test.ts`, `calendar-p1-timezone-recurrence.test.ts`, `calendar-p1-scheduler.test.ts`, `calendar-p1-sync.test.ts`) alongside preserving `calendar-p0.test.ts` 17/17.
- Add CMS & Mobile automated unit/component/Playwright timezone & UI tests (detailed in `P1_TEST_STRATEGY.md`).
- Run full Server `tsc`, `dist` build, Vitest suite, CMS `tsc --noEmit` & production build checks, Mobile `typecheck`, and produce P1 completion certification.

---

## 2. Complexity & Effort Estimates

| Workstream | Complexity | Risk Level | Rationale |
|---|---|---|---|
| **Stage A: Timezone, Recurrence DST & ICS** | High | Medium | Pure DST wall-clock math via `Intl.DateTimeFormat` + backward-compatible exception lookup |
| **Stage B: Unified Feeds & Cross-Module Sync** | High | Medium-High | Multi-module callers (`leave`, `crm`, `projects`, `helpdesk`, `hr/me-collaboration`), careful dedupe without breaking consumers |
| **Stage C: Scheduler Reliability & Vercel Cron** | High | Medium | Postgres advisory locks, channelStatus partial retry state, pre-auth cron secret handling |
| **Stage D: Web CMS UX & Public Booking Route** | Medium-High | Low-Medium | Large single component (`unified-calendar-app.tsx` 3,716 LOC), additive Next.js `/book/[tenantId]/[slug]` route |
| **Stage E: Mobile Parity & Deep Links** | Medium-High | Low-Medium | Multiple sheets/screens (`calendar.tsx`, form, detail, notifications, meetings, todo) |
| **Stage F: Test Suites & QA Certification** | Medium | Low | Isolated Vitest, CMS/Playwright, and Mobile tests + P0 regression run |

---

## 3. Definition of Done (P1)

P1 is complete **only when ALL criteria below are verified locally**:
1. Zero duplicate approved leave rows or duplicated recurring exceptions across `/api/calendar/events`, `/api/{hr,me}/calendar/events`, Web, and Mobile.
2. Verified UTC-8, UTC, and UTC+5:30 timezone correctness across Web Month/Week/Day/List, Mobile Day/Month/Year/All, DST weekly recurrence, and `.ics` export (all-day and timed).
3. Zero raw recipient UUIDs in Web Details/Share/Conflict/Audit modals or Mobile Event Detail; loading, empty, error, and `403 RBAC_EXPLICIT_DENY` states verified on both Web and Mobile.
4. Full Edit/Recurrence-Scope/Multi-Reminder/Sharing/Multi-day parity across Web and Mobile + working Web public booking page `/book/[tenantId]/[slug]` & Mobile `EssMeetingsPanel` RSVP/room fix.
5. `CalendarReminderScheduler` verified with zero starvation, `pg_try_advisory_lock` + atomic Todo claim concurrency safety, zero duplicate Pusher/email on `"both"` partial retry, automatic reschedule on `startDate` move, and working internal cron invocation.
6. All cross-module mutations (Chat, Mail, Leave, Projects, CRM, Helpdesk, Todos, Meetings) update Calendar views via unified query invalidation + Socket.IO/Pusher + role-aware deep links (`/hr/calendar`, `/me/calendar`, `/apps/calendar`).
7. **P0 Security Non-Regression (`17/17` passed)** + **All P1 automated tests passing** + `server tsc` / `dist`, `CMS tsc`, and `mobile-app typecheck` verified cleanly.
8. Zero `PlanGuard` or paid tier restrictions on any built-in Calendar feature; `google-calendar`, `outlook-calendar`, and `ios-calendar` remain independently isolated.
