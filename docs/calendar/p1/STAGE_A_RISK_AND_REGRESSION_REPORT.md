# MasterHRMS Calendar P1 — Stage A Risk & Regression Report

**Date:** 2026-12-16  
**Scope:** Security, Backward Compatibility, P0 Non-Regression, and Remaining Stage B–F Defects

---

## 1. P0 Regression Verification Results

- Executed `calendar-p0.test.ts` after final Stage A edits: **`17/17` passed** (`0` failures, `0` skipped).
- Confirmed preserved P0 invariants:
  - `server/src/lib/calendar-auth.ts` unmodified (`resolveCalendarActor`, `canUserAccessCalendarEvent`, `canUserMutateCalendarEvent`, `requireCalendarAdmin`, explicit `DENY` precedence).
  - Private event & personal `WorkspaceTodo` isolation untouched across `/api/calendar/events` and `/api/{hr,me}/calendar/events`.
  - Virtual recurrence `rec-{masterId}-{ts}` validation (`parseOccurrenceReference`, `isOccurrenceInSeries`) uses identical DST-aware `expandSeries` math as `GET /api/calendar/events` with extended `maxCountOverride: 1000`.
  - Public booking rate limiters, active tenant guard, conferencing Vault secret isolation, `CalendarSyncService` transactions, and Core vs 3-addon (`google-calendar`, `outlook-calendar`, `ios-calendar`) billing boundaries untouched.

---

## 2. Backward Compatibility & Historical Data Risk Assessment

| Area | Risk Checked | Mitigation / Verified Result |
|---|---|---|
| **Existing Historical DB Rows** | Whether historical `@db.Date` Holiday/Leave timestamps or pre-Stage-A UTC events break under zoned `.ics` formatting | `CalendarExportService` automatically detects date-only projections (`preserveCalendarDate`, `holiday-*`/`leave-*`/`todo-*`, `sourceDomain` in `holiday`/`leave`/`birthday`/`anniversary`) and preserves UTC calendar `YYYYMMDD` so date-only items never shift backward in UTC-negative zones. Zero DB timestamps modified. |
| **Legacy Pre-DST Exception Matching** | Historical exceptions saved before DST recurrence fix may carry shifted `originalStartTime` UTC timestamps (`±1h`) | `CalendarRecurrenceService.expandSeries` matches exact ISO timestamp first, then falls back cleanly to single-use local calendar date (`YYYY-MM-DD` in series TZ), ensuring zero duplicate exceptions and clean attachment. |
| **External Callers & Re-Exports** | Modules/tests importing `isValidIanaTimezone` or `zonedWallClockToUtcIso` from `booking-conferencing.service.ts` or calling synchronous `CalendarExportService.generateIcs` | Kept synchronous `generateIcs` signature (`string \| GenerateIcsOptions`) and re-exported `isValidIanaTimezone` and `zonedWallClockToUtcIso` from `booking-conferencing.service.ts`. |
| **Build Output Consistency (`server/dist`)** | Production `server/dist/` divergence from `server/src/` | Rebuilt `npx tsc` (`SERVER_DIST_OK`) and verified `password-worker.cjs` copied into `dist/lib/`. |

---

## 3. Remaining Defects / Work Explicitly Deferred to Stages B–F

Per Stage A governance, the following P1 items remain untouched and queued for Stages B–F:
- **Stage B (Feeds, Cross-Module Sync & Single-Event Lookup):**
  - `GET /api/calendar/events` `whereClause` still filters `startDate <= windowEnd && endDate >= windowStart` without `OR` on prior-month recurring masters (plus approved leave deduplication between `LeaveRequest` and `sourceModule: "hrms_leave"`, Holiday `category`/`branchIds` filtering, batched `shares` recipient metadata `recipientName`/`Email`/`AvatarUrl`, `GET /api/calendar/events/:id`, `hrCollaborationRouter` `isHR` narrowing & validation parity, and `CalendarSyncService` share pruning / delete hooks).
- **Stage C (Reminder Scheduler Reliability):**
  - `CalendarReminderScheduler` FIFO ordering (starvation fix), Postgres `pg_try_advisory_lock` + atomic Todo claim, `"both"` partial retry idempotency, reschedule re-arming on `startDate` shift, pre-auth `POST /api/calendar/reminders/process-due` cron secret handling, `parseTodoMeta` `isTrash`, and `ManagedSchedulerService` registration.
- **Stage D (Web CMS Calendar UX, Timezone & Cache/Realtime):**
  - `UnifiedCalendarApp` local/IANA multi-day grouping (fixing `e.startDate.startsWith(dayStr)`), attendee name/avatar rendering, loading/error/403 states, Edit parity, `/book/[tenantId]/[slug]`, and Chat/Mail/Leave/Socket.IO invalidations.
- **Stage E (Mobile Parity & Deep Links):**
  - Mobile multi-day bucketing, offset-aware ISO creation, `/hr/calendar`/`/me/meetings` deep links, `ErrorState` propagation, Edit/recurrence-scope/multi-reminder/ICS/meeting RSVP parity, and pre-existing unrelated `enterprise-addon-panels.tsx(380,64)` TS1382.

---

## 4. Governance Compliance Confirmation

- **Prisma Schema (`server/prisma/schema.prisma`):** Zero changes.
- **Database Migrations / Production DB:** Zero migrations or live DB writes executed.
- **Git / Deployment:** Zero `git commit`, `git push`, branch merge, or Vercel deployment executed.
- **CMS & Mobile Workspaces:** Zero modifications during Stage A (`CMS tsc` / `mobile-app` left untouched in Stage A).
