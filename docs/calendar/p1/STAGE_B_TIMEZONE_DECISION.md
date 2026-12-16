# MasterHRMS Calendar P1 — Stage B Timezone & Ambiguous DST Resolution Decision

**Date:** 2026-12-16  
**Scope:** Reconciling Stage A timezone fallback order (`calendar-timezone.ts`) with P1 Architecture (`explicit -> tenant -> UTC`) and documenting deterministic ambiguous fall-back DST resolution (`America/New_York — 2026-11-01 01:30`).

---

## 1. Timezone Fallback Reconciliation (`explicit -> tenantTimezone -> UTC`)

### Discrepancy Identified
- In Stage A, `server/src/lib/calendar-timezone.ts` set `DEFAULT_CALENDAR_TIMEZONE = "Asia/Kolkata"`, causing `resolveEffectiveTimezone(preferred, tenantTimezone)` to fall back to `"Asia/Kolkata"` when both `preferred` and `tenantTimezone` were omitted/invalid.
- Per `P1_TIMEZONE_ARCHITECTURE.md`, an `"Asia/Kolkata"` default MUST NOT silently override `"UTC"` or an actual user/tenant timezone when neither explicit nor tenant preferences are set.

### Authoritative Stage B Resolution Policy
1. **Unified Runtime Fallback Hierarchy (`calendar-timezone.ts`):**
   - `DEFAULT_CALENDAR_TIMEZONE` becomes `"UTC"`.
   - `resolveEffectiveTimezone(preferred, tenantTimezone, fallback = DEFAULT_CALENDAR_TIMEZONE)` resolves strictly in order:
     1. **Explicit validated timezone (`preferred`)** — user/event/request timezone (including `"UTC"`, `"America/Los_Angeles"`, `"Asia/Kolkata"`, etc.).
     2. **Tenant timezone (`tenantTimezone`)** — authoritative `Tenant.timezone` stored in PostgreSQL (`schema.prisma:78` keeps its database-level `@default("Asia/Kolkata")` for newly provisioned India tenants without altering schema or historical data).
     3. **Final runtime fallback (`"UTC"`)** — when neither explicit nor tenant timezone is valid/available.
2. **Caller Inspection Results:**
   - `CalendarService.getEvents`, `calendar.routes.ts` (`/events`, `/events/:id`, `/export/*`, `/recurrence/preview`): Resolve `Tenant.timezone` from `prisma.tenant.findUnique({ where: { id: tenantId }, select: { timezone: true } })`, then call `resolveEffectiveTimezone(ev.timezone, tenantTimezone)`. Thus:
     - A user/event in `"America/Los_Angeles"` resolves `"America/Los_Angeles"`.
     - A user/tenant configured in `"UTC"` resolves `"UTC"` (never overridden by `"Asia/Kolkata"`).
     - A tenant configured in `"Asia/Kolkata"` resolves `"Asia/Kolkata"`.
     - Any context lacking both explicit and tenant timezone safely falls back to `"UTC"`.
   - `BookingConferencingService`: `saveBookingType`, `provisionMeetingRoom`, and `bookAppointment` resolve `(input.timezone, existing?.timezone || tenantTimezone)` -> `"UTC"`, eliminating both hardcoded `"UTC"` override over tenant TZ and hardcoded `"Asia/Kolkata"` override over `"UTC"` tenants!
   - `CalendarRecurrenceService`: `expandSeries` & `previewOccurrences` honor `seriesEvent.timezone || options?.timezone`, falling back to `"UTC"`.
   - `CalendarExportService`: `generateIcs` & `generateGoogleCsv` honor `opts.timezone || opts.defaultTimezone || firstEvent.timezone`, falling back to `"UTC"`.

---

## 2. Deterministic Policy for Ambiguous Fall-Back DST Wall-Clock Hours

### Scenario Analyzed
- **Timezone:** `America/New_York` (`UTC-04:00` EDT -> `UTC-05:00` EST)
- **Date & Wall-Clock Time:** `2026-11-01 01:30`
  - First `01:30` occurs during **EDT (`UTC-04:00`)** -> `2026-11-01T05:30:00.000Z`
  - Clocks fall back at `02:00 EDT -> 01:00 EST` (`06:00:00.000Z`)
  - Second `01:30` occurs during **EST (`UTC-05:00`)** -> `2026-11-01T06:30:00.000Z`

### Deterministic Selection Policy (`compatible` / First Occurrence)
- `zonedWallClockToUtcDate(2026, 11, 1, 1, 30, 0, 0, "America/New_York")` computes:
  1. `guessUtcMs = Date.UTC(2026, 10, 1, 1, 30)` (`01:30Z`, which corresponds to `21:30 EDT` on Oct 31 -> `offset1 = -14400000ms`, `UTC-04:00`).
  2. `candidateMs = 01:30Z - (-4h) = 2026-11-01T05:30:00.000Z` (`01:30 EDT`, **first/earlier occurrence**).
  3. `offset2 = getTimeZoneOffsetMs(05:30Z, "America/New_York")` = `-14400000ms` (since fall-back happens 30 minutes later at `06:00Z`). Since `offset2 === offset1`, convergence terminates deterministically at **`2026-11-01T05:30:00.000Z`**.
- **Recurrence Stability:** A weekly recurring series scheduled at `01:30 America/New_York` starting `2026-10-25` expands deterministically across the fall-back boundary as:
  - `2026-10-25T05:30:00.000Z` (`01:30 EDT`)
  - `2026-11-01T05:30:00.000Z` (`01:30 EDT` — first occurrence, matches RFC 5545 / IANA tzdb `compatible` disambiguation)
  - `2026-11-08T06:30:00.000Z` (`01:30 EST` — standard time)
  - `2026-11-15T06:30:00.000Z` (`01:30 EST`)
- **Justification:** Selecting the earlier (`compatible`) instance guarantees zero regression for Stage A math, satisfies RFC 5545 Section 3.3.5 ("treat repeated times using the first occurrence"), and prevents series exceptions or virtual `rec-{masterId}-{ts}` IDs from oscillating. Dedicated regression tests are added in Stage B verification.
