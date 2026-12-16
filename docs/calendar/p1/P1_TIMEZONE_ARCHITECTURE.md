# MasterHRMS Calendar Module — P1 Timezone & Date Architecture

**Date:** 2026-12-16  
**Objective:** Guarantee 100% consistent wall-clock display, day/week/month/year bucketing, all-day spans, DST recurrence expansion, `.ics` export, and reminder formatting across Web, Mobile, and Backend without mutating historical DB timestamps.

---

## 1. Core Architectural Principles

1. **Canonical Instant Storage (Zero Schema Mutation):**
   - `CalendarEvent.startDate` and `CalendarEvent.endDate` remain UTC `DateTime` instants in PostgreSQL. **No historical database rows will be shifted or rewritten.**
   - `CalendarEvent.timezone` holds the authoritative IANA timezone string for the event (e.g., `"Asia/Kolkata"`, `"America/New_York"`, `"Europe/London"`).
2. **Authoritative Timezone Resolution Order:**
   - Because `server/prisma/schema.prisma` has `Tenant.timezone` (`line 78`) and `CalendarEvent.timezone` (`line 5894`) — and **no `User.timezone` column**:
     - **Display & Grouping Timezone (Grid/List/Scheduler Client):** `explicitUserUiTimezoneOverride || deviceOrBrowserIntlTimezone || tenantTimezone || "UTC"`.
     - **Event Creation Default Timezone:** `explicitSelection || tenantTimezone || deviceOrBrowserIntlTimezone || "UTC"`.
     - **Event Recurrence Expansion Timezone (`CalendarRecurrenceService`):** `seriesEvent.timezone || tenantTimezone || "UTC"` (ensures a recurring meeting scheduled at "09:00 AM America/New_York" stays 09:00 AM America/New_York across DST changes regardless of viewer host timezone).
     - **Notification / Reminder Formatting Timezone:** `event.timezone || tenantTimezone || "UTC"` (and include timezone abbreviation like `09:30 AM IST` or `EST`/`EDT` cleanly in emails).
     - **Validation Rule:** Validate all incoming `timezone` strings via `Intl.DateTimeFormat(undefined, { timeZone: tz })`; fallback safely on invalid inputs (`400 INVALID_TIMEZONE` on explicit invalid user payload, or fallback to `Tenant.timezone` for legacy dirty data).
3. **Never Compare UTC `.toISOString()` Prefix Against Local Calendar Dates:**
   - **Rule:** Client & server grid bucketing MUST NEVER execute `isoString.startsWith(localDayStr)` or `rawString.slice(0, 10)` on UTC timestamps.
   - Instead, convert every event instant into a local/target-timezone `YYYY-MM-DD` date key via `Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })`.

---

## 2. Exact Defect Analysis & Target Algorithms

### 2.1 Web & Mobile Day/Week/Month/Year Bucketing (Overlap Semantics)

**Current Bugs:**
- Web (`CMS/src/components/calendar/unified-calendar-app.tsx:718, 2046, 2151, 2246, 2254`) normalizes `startDate` to UTC `.toISOString()` and filters `e.startDate.startsWith(dayStr)`.
- Mobile (`mobile-app/app/apps/calendar.tsx:148-163, 221-222`) indexes events strictly by `getEventDateKey(ev.startDate)` and ignores `ev.endDate`.
- Adjacent screens (`tasks-calendar-view.tsx`, `me/leave/team-calendar/page.tsx`, `hr/payroll/calendar/page.tsx`, `ess/helpers.ts`) also use `.toISOString().slice(0, 10)` or `raw.slice(0, 10)`.

**Target Algorithm (`getEventCoveredDateKeys(event, displayTimeZone)`):**
1. **If `event.allDay` is `true`:**
   - Interpret all-day bounds carefully across legacy sources:
     - Standard DB rows from Web/Mobile forms store e.g. `2026-12-16T00:00:00`..`T23:59:59` (or `@db.Date` UTC midnight `2026-12-16T00:00:00.000Z` for Holidays/Leaves/Birthdays).
     - **Important nuance:** Date-only tables (`Holiday.date`, `Employee.dateOfBirth`, `Employee.joiningDate`) are stored as PostgreSQL `@db.Date` (midnight `00:00:00.000Z`). Converting `2026-12-16T00:00:00.000Z` to `America/New_York` (`UTC-5`) would shift a `@db.Date` holiday backwards to `2026-12-15`!
     - **Solution:**
       - For `@db.Date`-backed projections (`Holiday`, `Birthday`, `Anniversary`) and Leave date-only ranges: preserve the canonical calendar `YYYY-MM-DD` extracted cleanly from UTC (`utcDateKey(startDate)`) when marking calendar date boundaries, OR emit calendar dates explicitly (`startDayKey`/`endDayKey`) from the backend!
       - For timed `CalendarEvent` (`allDay: false`) and ad-hoc `allDay` events created in a specific timezone: format `startDate` & `endDate` in `displayTimeZone` (for timed events) or `event.timezone` (for calendar all-day events, clamping exact inclusive end timestamps `-1ms` if `endDate` equals next day `00:00:00` so an exclusive midnight boundary does not bleed onto the next day).
2. **Interval Overlap Check for Day `dayStr` (`YYYY-MM-DD`):**
   - `startKey = resolveEventStartDayKey(event, displayTimeZone)`
   - `endKey = resolveEventEndDayKey(event, displayTimeZone, startKey)` (note: for a timed meeting `2026-12-16 22:00` to `2026-12-17 02:00`, `startKey = "2026-12-16"`, `endKey = "2026-12-17"`, so it renders on **both** Dec 16 and Dec 17!).
   - An event belongs to day cell `dayStr` iff `startKey <= dayStr && dayStr <= endKey`.

### 2.2 Mobile Event Creation Timestamp Serialization

**Current Bug:**
- `mobile-app/app/sheets/calendar-event-form.tsx:310-311, 344` sends `startDate: "${date}T${startTime}:00"` (no `Z` or offset) + hardcoded `timezone: "Asia/Kolkata"`. When the Node backend runs in UTC (cloud/Vercel) and a user in `America/Chicago` or `Asia/Kolkata` submits `2026-12-16T09:00:00`, `new Date("2026-12-16T09:00:00")` parses as `09:00 UTC` (`14:30 IST`), shifting the event by 5.5 hours!

**Target Algorithm:**
- Reuse IANA wall-clock-to-UTC ISO conversion on Mobile & Web (or compute exact offset via `Intl.DateTimeFormat` for the selected `eventTimezone`):
  - Given `date = "2026-12-16"`, `time = "09:00"`, and `eventTimezone = "Asia/Kolkata"` (or resolved device/tenant timezone), convert to unambiguous UTC ISO `"2026-12-16T03:30:00.000Z"` **or** send unambiguous ISO with numeric offset `"2026-12-16T09:00:00+05:30"`.
  - Send `timezone: eventTimezone` alongside unambiguous ISO timestamps. Server `new Date(...)` parses identically regardless of Node host OS timezone (`UTC` vs local).

### 2.3 DST-Safe Recurrence Expansion (`CalendarRecurrenceService`)

**Current Bug (`server/src/services/calendar-recurrence.service.ts:313-397`):**
- Uses `Date.prototype.getHours()`, `setHours()`, `setDate()`, `setMonth()`, `setFullYear()`, which operate in server OS local timezone (UTC on Vercel/Linux cloud).
- When an event in `America/New_York` (`UTC-5` winter / `UTC-4` summer) recurs `FREQ=WEEKLY` from March 1 to March 22, adding 7 calendar days while keeping UTC hours shifts the local time from `09:00 EST` to `10:00 EDT`!

**Target Algorithm (`server/src/lib/calendar-timezone.ts` + `CalendarRecurrenceService`):**
1. Extract wall-clock components `(year, month, day, hour, minute, second)` of `seriesEvent.startDate` inside `tz = seriesEvent.timezone || "Asia/Kolkata"` using `Intl.DateTimeFormat`.
2. Compute duration `durationMs = seriesEvent.endDate.getTime() - seriesEvent.startDate.getTime()` (preserving duration, or keeping end wall-clock for multi-day all-day events).
3. Step calendar dates purely in `(year, month, day)` integer arithmetic (DAILY `day + interval`, WEEKLY Sunday-anchored week loop matching `BYDAY` in `tz`, MONTHLY clamped to `daysInMonth`, YEARLY clamped to Feb 28/29).
4. Convert each stepped `(y, m, d, wallHour, wallMinute, wallSecond)` back to a UTC `Date` using two-pass IANA offset conversion (`zonedWallClockToUtcDate(parts, tz)` — already proven in `BookingConferencingService:748-793`), handling DST spring-forward gaps gracefully by advancing past non-existent wall clock (or mapping deterministically).
5. **Exception Matching Resilience (`expandSeries` line 226):** Match exception rows by `(exc.originalStartTime timestamp)` OR `(formatDateKeyInTimeZone(exc.originalStartTime, tz) === formatDateKeyInTimeZone(occStartDate, tz))` so historical pre-P1 DST exceptions still attach cleanly to the series occurrence without duplicating!

### 2.4 Backend Validation & Date-Range Window Fixes

- **Creator "Today" Check (`calendar.routes.ts:1226-1237, 1719-1730`):** Compute `todayKey = formatDateKeyInTimeZone(new Date(), effectiveTimezone)` and `eventStartKey = formatDateKeyInTimeZone(parsedStart, effectiveTimezone)`. Allow `eventStartKey >= todayKey`, eliminating server-local vs UTC midnight mismatch!
- **Holiday Date Filtering (`calendar.routes.ts:1110-1114`):** Extract `startDayKey = utcOrTzDateKey(startDate)` -> query `@db.Date` bounds safely with 1-day margin `gte: dayMinus1, lte: dayPlus1` and filter precisely on calendar `YYYY-MM-DD`, never dropping boundary holidays for `UTC+5:30` requests like `2026-05-01T00:00:00+05:30` (`2026-04-30T18:30:00Z`).
- **`BookingConferencingService.saveBookingType` (`line 1454`):** Default `timezone` to `tenantRecord.timezone || "Asia/Kolkata"` rather than hardcoded `"UTC"`.

### 2.5 `.ics` RFC 5545 Export Correctness

- **Backend (`CalendarExportService.generateIcs`, `calendar-export.service.ts:37-105`):**
  - Read `Tenant.timezone` via `options.tenantId` (if passed) instead of hardcoded `"X-WR-TIMEZONE:Asia/Kolkata"`.
  - When `ev.allDay` is true, compute `YYYYMMDD` in `ev.timezone || tenantTimezone` (unless source is `@db.Date` Holiday/Leave/Birthday, where calendar UTC date is preserved), preventing `T00:00:00+05:30` (`18:30Z` previous day) from shifting back 1 calendar day in `DTSTART;VALUE=DATE`.
- **Web Client Fallback (`unified-calendar-app.tsx:1357, 1385`):** Format `DTSTART;VALUE=DATE` / `DTEND;VALUE=DATE` using event-timezone components, never UTC on local-midnight strings, and use dynamic `resolvedTimezone` for `X-WR-TIMEZONE`.
