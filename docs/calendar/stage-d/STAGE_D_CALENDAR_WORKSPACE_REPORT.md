# MASTERHRMS Calendar Stage D — Calendar Workspace Architecture Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/components/calendar/unified-calendar-app.tsx` (`2,101` LOC — decomposed from `4,082` LOC monolith)
- `CMS/src/components/calendar/calendar-grid-views.tsx` (`752` LOC)
- `CMS/src/components/calendar/calendar-types.ts` (`286` LOC)
- `CMS/src/lib/calendar-helpers.ts` (`848` LOC)

---

## 1. Workspace Architecture & UI Decomposition

`UnifiedCalendarApp` was modularized into single-responsibility components without changing external route entry points (`/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar`):

- **`UnifiedCalendarApp` (`CMS/src/components/calendar/unified-calendar-app.tsx`):** Manages tenant/viewer timezone state (`resolveEffectiveTimeZone`), query fetching (`/api/calendar/events`, composite `/api/v1/hr/calendar/events` vs `/api/v1/me/calendar/events`, `/api/calendar/categories`, `/api/calendar/rooms`, `/api/calendar/eligible-recipients`), search and multi-filter controls, mini-calendar navigator, upcoming list, category management, URL deep-linking (`?eventId=` and `?date=YYYY-MM-DD`), explicit `RBAC_EXPLICIT_DENY` state, and mutation orchestration.
- **`CalendarGridViews` (`CMS/src/components/calendar/calendar-grid-views.tsx`):** Implements all 5 view modes (`Month`, `Week`, `Day`, `Year`, `List`) plus skeleton loading states.
- **`calendar-types.ts` & `calendar-helpers.ts`:** Hold shared DTO interfaces, `COLOR_SWATCHES`, `buildYearMonthGrid`, `getEventDaySlotMetrics`, `getTimeHmInTimeZone`, `parseTimeMinutesInTimeZone`, and `getSelectableTimeZones`.

---

## 2. Implemented Workspace Controls & Verified Capabilities

1. **Header & Navigation Controls:**
   - `PageHeader` with active portal title (`Calendar`, `Workspace Calendar`, `My Schedules & Calendar`) and active IANA timezone badge + `<Select>` switcher (`Viewer Timezone`).
   - `Today`, `Previous`, `Next` navigation buttons and period label (`MMMM yyyy`, `MMMM d, yyyy`, `yyyy`).
   - View mode switcher (`Month`, `Week`, `Day`, `Year`, `List`) + automatic mobile initial default (`List` below `640px`, full view switcher always selectable).
   - Quick-create (`+ Create New Event`), ICS Export, Google CSV Export, and external sync status inspection (`/api/calendar/google-sync/status`).
2. **Views Implemented with Live/Contract Backend Feeds:**
   - **Month View:** 7-column grid with per-day badges, recurring/reminder icons, all-day pills, and `+N more` overflow popover/drawer support; keyboard-accessible grid cells.
   - **Week View:** 7-day hourly timeline grid (`12 AM`–`11 PM`) with dedicated `All Day` rail, midnight-safe `todayDateStr` highlight (60-second tick in viewer timezone via `getDateKeyInTimeZone`), and `getEventDaySlotMetrics` for multi-day & overnight positioning.
   - **Day View:** Single-day 24-hour slot grid with hourly click-to-create slot activation (`openQuickCreate(date, hour)`).
   - **Year View:** 12-month compact density overview (`buildYearMonthGrid`) showing monthly mini-grids and busy day indicators; clicking any day jumps to Day/Month context.
   - **Agenda / List View:** Chronological event stream with time, timezone, room/location, recurring indicator, and RSVP status.
3. **Filtering, Search & State Handling:**
   - Text search across title, description, location, and organizer.
   - Dynamic sidebar category toggles (system + tenant DB categories created via `POST /api/calendar/categories`), status filter (`confirmed`, `tentative`, `cancelled`), source domain filter (`calendar`, `todo`, `projects`, `crm`, `helpdesk`, `birthday`, `anniversary`, `interview`, `onboarding`, `leave`, `holiday`, `training`), and participant selector.
   - Dedicated loading skeleton, empty states, explicit `403` / `RBAC_EXPLICIT_DENY` view (`data-testid="calendar-permission-denied"` — `"Calendar Access Restricted"`), and composite error surfacing.

---

## 3. Verification Summary

- Verified via CMS TypeScript (`tsc --noEmit`: 0 errors) and ESLint (`0` errors, `0` warnings on `unified-calendar-app.tsx`, `calendar-grid-views.tsx`, `calendar-types.ts`, `calendar-helpers.ts`).
- Verified visually and interactively in Chromium Playwright (`calendar-stage-d-playwright.mjs` Scenario B): Month, Week, Day, Year, List switching, Month & Week desktop captures, mobile `390x844` and tablet `768x1024` zero horizontal overflow, and `DENY` restriction view (`09-calendar-explicit-deny.png`).
