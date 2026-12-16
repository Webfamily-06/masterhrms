# MasterHRMS Calendar P1 — Stage A Implementation Report

**Date:** 2026-12-16  
**Stage:** Stage A — Shared Timezone Utilities, DST-Safe Recurrence, Exception Matching, ICS Export & Booking Tenant Defaults  
**Execution Status:** **COMPLETE — Awaiting Explicit Approval Before Stage B**  
**Governance:** Strictly Stage A only. Zero Prisma schema changes, zero migrations, zero database mutations, zero `git push` / merge / Vercel deployment, and zero unrelated module edits.

---

## 1. Root Causes Corrected in Stage A

1. **No Shared Validated IANA Timezone Engine:**
   - Only `booking-conferencing.service.ts` contained private DST offset math (`getTimeZoneOffsetMs`, `zonedWallClockToUtcIso`), while `CalendarRecurrenceService`, `CalendarExportService`, and `calendar.routes.ts` hardcoded `"Asia/Kolkata"` or fell back to server OS local timezone methods.
   - Created canonical `server/src/lib/calendar-timezone.ts` implementing Intl-based IANA validation, fallback normalization, local wall-clock part extraction, two-pass DST convergence, and pure proleptic Gregorian calendar arithmetic.
2. **OS Local `Date` Methods Breaking DST in `CalendarRecurrenceService`:**
   - `calculateDates` (`calendar-recurrence.service.ts`) used `.getHours()`, `.setHours()`, `.setDate()`, `.setMonth()`, `.setFullYear()` in host OS timezone (UTC on serverless hosts). During DST transitions (`America/New_York`, `America/Los_Angeles`, `Europe/London`), local wall-clock times shifted by ±1 hour.
   - Refactored `calculateDates`, `expandSeries`, and `previewOccurrences` to perform Gregorian calendar arithmetic in `(year, month, day)` and resolve every candidate back to UTC via `zonedWallClockToUtcDate(..., tz)` preserving local wall-clock hours, clamping `MONTHLY` (Jan 31 -> Feb 28 -> Mar 31) and `YEARLY` (Feb 29 -> Feb 28 -> Feb 29), and preserving local wall-clock bounds on `allDay` DST transition days.
3. **Recurring Exception Duplication & `<!--META:...-->` Leaks:**
   - `expandSeries` previously matched exceptions solely on exact `originalStartTime.toISOString()` and overwrote keys if duplicate rows existed, while leaking internal `<!--META:...-->` JSON comments into expanded descriptions. Additionally, `GET /api/calendar/events` (`calendar.routes.ts`) pushed expanded exception rows without removing the raw exception row already mapped into `formatted`, causing in-window exceptions to appear twice.
   - Added deduplicated exception registration by `id`, two-tier matching (exact ISO timestamp -> single-use local calendar date key in series timezone), `stripInternalCalendarMeta` sanitization, `maxCountOverride: 1000` in `isOccurrenceInSeries`, and raw-exception deduplication in `GET /api/calendar/events`.
4. **Hardcoded `X-WR-TIMEZONE:Asia/Kolkata` & Shifted All-Day `VALUE=DATE` in `CalendarExportService`:**
   - `CalendarExportService.generateIcs` hardcoded `X-WR-TIMEZONE:Asia/Kolkata` and formatted `DTSTART;VALUE=DATE` / `DTEND;VALUE=DATE` via `getUTCDate()` + `86400000ms` addition, which shifted zoned all-day events back 1 day (`Asia/Kolkata` `18:30Z`) or doubled single-day UTC-negative events (`America/New_York` `04:59Z`).
   - Updated `generateIcs` (and `generateGoogleCsv`) to resolve effective timezone from options/tenant/event, format all-day `VALUE=DATE` in the event's IANA timezone (while preserving UTC date-only bounds for `@db.Date` Holiday/Leave projections and handling exclusive `00:00:00` end bounds cleanly), strip `<!--META:...-->`, and pass resolved `Tenant.timezone` from `/export/ics`, `/export/google-csv`, and `/events/:id/export/ics`.
5. **Booking Service Duplicate Timezone Math & Hardcoded `"UTC"` Default:**
   - Removed duplicate `isValidIanaTimezone`, `getTimeZoneOffsetMs`, and `zonedWallClockToUtcIso` from `BookingConferencingService` and re-exported the canonical implementations from `calendar-timezone.ts`.
   - Added optional `getTenantTimezone(tenantId)` on `BookingConferencingStore` (`PrismaBookingConferencingStore` & `InMemoryBookingConferencingStore`) so `saveBookingType` defaults omitted timezones to `Tenant.timezone` (instead of `"UTC"`) and generated room/appointment ICS invites propagate the resolved/booking timezone.

---

## 2. Timezone & DST Handling Algorithm (`server/src/lib/calendar-timezone.ts`)

1. **Validation & Resolution Hierarchy (`isValidIanaTimezone`, `normalizeIanaTimezone`, `resolveEffectiveTimezone`):**
   - Rejects empty strings and bare numeric offsets (`+05:30`), validates against `Intl.DateTimeFormat("en-US", { timeZone })`, and resolves `preferred -> tenantTimezone -> DEFAULT_CALENDAR_TIMEZONE ("Asia/Kolkata") -> "UTC"`.
2. **Two-Pass DST Offset Convergence (`zonedWallClockToUtcDate`):**
   - Forms an initial UTC guess `guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms)`.
   - Evaluates `offset1 = getTimeZoneOffsetMs(new Date(guessUtcMs), tz)` and computes `candidateMs = guessUtcMs - offset1`.
   - Evaluates `offset2 = getTimeZoneOffsetMs(new Date(candidateMs), tz)`. When `offset2 !== offset1`, verifies via `getZonedWallClockParts(new Date(guessUtcMs - offset2), tz)`:
     - On **standard/valid wall clocks across DST boundaries** (e.g., `09:00` on `2026-03-08`), adjusts cleanly to `guessUtcMs - offset2` (`13:00Z` = `09:00 EDT`).
     - On **non-existent spring-forward gap hours** (e.g., `02:30` on `2026-03-08` in `America/New_York`), keeps the post-gap shifted hour (`03:30 EDT`) rather than rolling backward into `01:30 EST`.
     - On **ambiguous fall-back repeated hours** (e.g., `01:30` on `2026-11-01`), converges deterministically without looping.
3. **Preservation of Historical DB Timestamps & API Compatibility:**
   - Zero database columns or historical UTC timestamps were modified.
   - `CalendarExportService.generateIcs`, `generateGoogleCsv`, `CalendarRecurrenceService.expandSeries`, `previewOccurrences`, and `BookingConferencingService` retain 100% backward-compatible parameter signatures.

---

## 3. Security, P0 Non-Regression & Next Step

- **Zero changes** were made to `server/src/lib/calendar-auth.ts`, permission overrides, tenant isolation filters, private event guards, `CalendarSyncService`, or provider add-on entitlements (`google-calendar`, `outlook-calendar`, `ios-calendar` remain independent; Core Calendar, Bookings, Conferencing, Rooms, Reminders, ICS Export remain unlocked on all plans).
- **Stage B–F Status:** Intentionally NOT started. Waiting for user review and explicit authorization to begin **Stage B** (Unified Feeds & Cross-Module Sync).
