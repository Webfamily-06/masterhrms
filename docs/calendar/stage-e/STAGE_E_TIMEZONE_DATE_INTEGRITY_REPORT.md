# MASTERHRMS Calendar Stage E — Timezone & Date Integrity Report

**Date:** 2026-12-17  
**Utilities:** `mobile-app/utils/calendar.ts`, `mobile-app/components/calendar/calendar-filter-sheet.tsx`

---

## 1. Resolution Hierarchy

Calendar date and time operations follow the authoritative hierarchy:
1. Explicit event timezone / viewer display override (`viewerTzOverride` or `event.timezone`)
2. Workspace tenant timezone (`tenant?.timezone`)
3. Device OS timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`)
4. `'UTC'` final fallback — with **zero** hardcoded `'Asia/Kolkata'` fallback in event forms, views, or formatters.

## 2. IANA Validation & DST-Safe Conversion

- `isValidIanaTimeZone` validates via `Intl.DateTimeFormat` while explicitly rejecting bare numeric offsets (e.g., `+05:30`).
- `getSelectableTimeZones` surfaces a curated list of 20 global IANA zones plus any active custom zone.
- `zonedWallClockToUtcIso(dateYmd, timeHm, timeZone)` implements a two-pass UTC offset resolution algorithm aligned with `server/src/lib/calendar-timezone.ts`, accurately handling EST/EDT (`America/New_York`), IST (`Asia/Kolkata`), and DST boundary shifts during event creation, editing, and custom reminder scheduling.
- `allDay` events preserve UTC-midnight calendar day keys (`YYYY-MM-DDT00:00:00.000Z` -> `YYYY-MM-DDT23:59:59.000Z`) so `@db.Date` items never shift by -1 day across Americas timezones (`getDateKeyInTimeZone`).
- `CalendarTimeZoneModal` is shared across `CalendarAppScreen` (viewer timezone switcher), `CalendarEventFormSheet` (event timezone picker), and `PublicBookingScreen` (visitor timezone switcher).
