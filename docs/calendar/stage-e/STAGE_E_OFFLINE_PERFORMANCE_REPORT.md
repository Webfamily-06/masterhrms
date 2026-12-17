# MASTERHRMS Calendar Stage E — Offline, Error Handling & Performance Report

**Date:** 2026-12-17

---

## 1. Network & Error Resilience

- **Offline Awareness:** `CalendarAppScreen` integrates `OfflineBanner` cleanly and surfaces a subtle non-blocking stale-cache warning (`Showing cached calendar items. Refresh when back online to sync latest changes.`) when background refetches fail while cached events remain visible. Offline mutations are **never** misrepresented as saved to the server.
- **Granular Error Differentiation:** `CalendarEventDetailSheet`, `CalendarEventFormSheet`, `EssMeetingsPanel`, `HrMeetingsPanel`, and `PublicBookingScreen` handle `401`, `403 RBAC_EXPLICIT_DENY`, `404`, `409 SCHEDULING_CONFLICT` / `SLOT_ALREADY_BOOKED`, `422 PROVIDER_NOT_CONFIGURED`, `429`, and transient network failures explicitly with Retry controls where recoverable.
- **Bounded Query Retries & Caching:** Calendar queries set structured stale times (`25s–60s`, categories `5m`) and bounded retries (`retry: 1`, disabled on 403/404/provider summary reads where expected) so offline tabs do not loop retries.

## 2. Rendering & State Performance

- Decomposed `CalendarAppScreen` into memoized subcomponents (`calendar-views.tsx`, `calendar-filter-sheet.tsx`, `calendar-reminder-editor.tsx`) using `useMemo` maps (`eventsByDate`, `categoryColorMap`), overlap layout precomputation, and `AgendaListViewPanel` incremental window pagination (`+35` items per load).
- Eliminated cascading state synchronization inside `useEffect` in `calendar-event-form.tsx` via key-based form initialization (`CalendarEventFormBody`).
