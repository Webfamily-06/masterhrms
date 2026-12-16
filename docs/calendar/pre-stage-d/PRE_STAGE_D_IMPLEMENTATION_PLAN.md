# MasterHRMS Calendar — Pre-Stage D Implementation Plan

**Execution Mode:** Controlled Phased Remediation (Zero Stage D/E feature additions, zero schema migrations)

---

## Phased Workstreams

1. **Workstream 1 — P0 Critical Security (`CAL-DEF-001`, `CAL-DEF-002`, `CAL-DEF-003`)**
   - Centralize Todo update/delete authorization in `TodoService` + tighten `hr-collaboration.routes.ts` / `me-collaboration.routes.ts` ownership & `DENY` checks (`403`/`404`).
   - Rebuild `collectAuthorizedExportEvents` in `calendar.routes.ts` with per-record privacy, `DENY` enforcement, structured Todo ownership/assignee checks, exclusion of trashed/archived Todos, `team` visibility, `[SharedWith:]`, and prior recurring masters.
   - Harden `CalendarExportService` against ICS CRLF/`VALARM` injection (sanitizing `URL:`, `RRULE:`, `ORGANIZER:MAILTO:`, parameters, and folding lines cleanly) and Google CSV spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
   - Exit Gate: Write & pass `calendar-pre-d-security.test.ts`, `calendar-pre-d-export-security.test.ts`, `calendar-pre-d-export-injection.test.ts`.

2. **Workstream 2 — P1 Backend Integrity, Contracts & Performance (`CAL-DEF-004`–`010`, `018`, `020`)**
   - Guard `POST /conferencing/rooms`; prevent simulated conferencing/sync stubs from claiming live provisioning/sync success (`CAL-DEF-004`, `005`).
   - Harden `BookingConferencingService` against overlapping `CalendarEvent`/`Meeting`/recurring conflicts, enforce transactional booking writes & document normalized table schema requirement if multi-instance `Setting` blob atomicity is blocked by schema (`CAL-DEF-006`).
   - Implement `recurrenceScope` (`this_occurrence`, `this_and_following`, `entire_series`) across `DELETE`, fix `PUT`/`cancel`/`RSVP` series integrity + `CalendarConflictService` recurrence & `MeetingAttendee` checks + advisory locking (`CAL-DEF-007`, `008`), documenting `schema.prisma:5898` FK cascade blocker cleanly.
   - Resolve `Employee.id -> User.id` canonically in share endpoints and persist `recipientIds` in `hr-collaboration.routes.ts` (`CAL-DEF-009`).
   - Scan all permission entries for explicit `DENY` in `calendar-auth.ts`, align `hr`/`hr_manager` role tokens cleanly, and enforce strict `isHR: false` isolation in `CalendarService.getEvents` (`CAL-DEF-010`).
   - Fix `requireActiveSubscription` `/api/calendar/public` exemption, title/category/timezone/`recurrenceUntil`/`allDay` input validation, case-insensitive emails, `/me/calendar/events` PII minimization, and batched recipient lookups (`CAL-DEF-018`, `020`).
   - Exit Gate: Write & pass `calendar-pre-d-booking.test.ts`, `calendar-pre-d-recurrence.test.ts`, `calendar-pre-d-sharing.test.ts`, `calendar-pre-d-auth.test.ts`, `calendar-pre-d-validation.test.ts`.

3. **Workstream 3 — Web Stabilization (`CAL-DEF-011`–`014`, `019`, ESLint)**
   - Fix `hr/meetings` booking copy link (`CAL-DEF-011`) & document/stabilize public route safely without inventing Stage D UI.
   - Integrate Stage B `GET /api/calendar/events/:id` hydration, fix `{ data }` share parsing, render attendee names instead of UUIDs (`CAL-DEF-012`), timezone-aware bucketing, Edit recurrence/`allDay`/conflict scope (`CAL-DEF-013`), remove employee `/calendar` 403 call, expose loading/error states, align Chat/Pusher/Socket keys (`CAL-DEF-014`), fix `WorkspaceShell.tsx` & `mail-utility-panel.tsx` (`CAL-DEF-019`), and resolve all 65 ESLint issues cleanly.
   - Add CMS automated tests via Node 24 native test runner (`npm run` / `node --test`).

4. **Workstream 4 — Mobile Stabilization (`CAL-DEF-015`–`017`, `019`)**
   - Fix `TS1382` and `HrMeetingsPanel` organizer contract; fix `{ attendeeConflicts, roomConflict }` + RBAC override (`CAL-DEF-015`).
   - Fix push deep links (`/hr/calendar`, `/me/meetings`), cold-start `GET /events/:id` hydration, `mergeCalendarEvents` dedup, reachable `ErrorState` (`CAL-DEF-016`).
   - Preserve secondary reminders & recurrence on edit, fix `Asia/Kolkata`/offset-less timestamps & `@db.Date` shift, fix category/recipient truncation & search, add `/sheets/*` auth guard (`CAL-DEF-017`, `019`).
   - Add Mobile automated tests via Node 24 native test runner and verify `mobile-app` `npx tsc --noEmit` exits `0`.

5. **Workstream 5 — Cross-Workspace Regression & 16 Reports**
   - Re-run all builds (`server/dist` rebuild too? Check existing workflow — run `npx tsc --noEmit` & `vitest`), verify all baseline + new tests pass, write all 16 reports in `docs/calendar/pre-stage-d/`, and stop cleanly before Stage D.
