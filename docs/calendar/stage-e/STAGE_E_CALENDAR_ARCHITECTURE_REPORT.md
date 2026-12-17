# MASTERHRMS Calendar Stage E — Mobile Calendar Architecture Report

**Date:** 2026-12-17  
**Entry Screen:** `mobile-app/app/apps/calendar.tsx`

---

## 1. Architectural Separation

The Pre-Stage D 1,439-line single-file screen in `mobile-app/app/apps/calendar.tsx` was decomposed into clear, single-responsibility layers under `mobile-app/`:

1. **Domain & Timezone Engine (`mobile-app/utils/calendar.ts`):** Pure TypeScript utilities (zero runtime React dependencies, Node native strip-types compatible for unit testing) handling IANA validation, DST-safe two-pass wall-clock conversion (`zonedWallClockToUtcIso`), multi-day/overnight slot slicing (`getEventDaySlotMetrics`), recurrence RRULE serialization/parsing, conflict normalization, RBAC permission predicates (`isExplicitCalendarPermissionDenied`, `hasElevatedCalendarAccess`, `canOverrideSchedulingConflicts`), and validation (`validateCalendarEventDraft`, `validatePublicBookingForm`).
2. **Typed API Service (`mobile-app/services/hrms-api.ts`):** Typed interfaces and request methods covering Calendar CRUD, composite feeds (strictly preserving `RBAC_EXPLICIT_DENY`), proactive conflict checks, recurrence previews, conferencing provider/room APIs, HR/ESS meetings & action items, booking administration, and `skipAuth: true` public booking endpoints.
3. **Reusable Calendar UI Components (`mobile-app/components/calendar/`):**
   - `calendar-types.ts` — View modes, filter state model, event matcher, accent resolver.
   - `calendar-filter-sheet.tsx` — `CalendarFilterModal` and shared searchable `CalendarTimeZoneModal`.
   - `calendar-views.tsx` — Modular `MonthViewPanel`, `WeekViewPanel`, `DayViewPanel`, `YearViewPanel`, and `AgendaListViewPanel`.
   - `calendar-reminder-editor.tsx` — Multi-reminder editor supporting unlimited reminders, relative presets, custom absolute date/time + labels, per-channel pickers, and truthful delivery state pills.
4. **Native Route Sheets & Screens:**
   - `mobile-app/app/apps/calendar.tsx` — Workspace shell, search, timezone bar, navigation controls, deep-link param hydration, `OfflineBanner`, ICS feed export, and explicit DENY card.
   - `mobile-app/app/sheets/calendar-event-form.tsx` — Key-hydrated `CalendarEventFormBody` for Create/Edit (eliminating Pre-Stage D's `react-hooks/set-state-in-effect` violation).
   - `mobile-app/app/sheets/calendar-event-detail.tsx` — Detail inspection, inline Share/Revoke, RSVP, `.ics` export, 3-scope delete, cancel with reason/note, audit trail, and distinct 403/404 cold-link errors.
   - `mobile-app/app/book/[tenantId]/[slug].tsx` — Unauthenticated public booking route registered outside `isProtectedPrefix` in `app/_layout.tsx`.
