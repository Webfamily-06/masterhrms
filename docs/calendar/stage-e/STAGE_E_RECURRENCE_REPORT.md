# MASTERHRMS Calendar Stage E — Recurrence Engine UI Report

**Date:** 2026-12-17  
**Files:** `mobile-app/utils/calendar.ts`, `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/app/sheets/calendar-event-detail.tsx`

---

## 1. Full Recurrence Configuration

- **Supported Frequencies:** `none`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`.
- **Interval & Weekdays:** Stepper for `INTERVAL` (`1..365`) and weekday toggle chips (`SU..SA` -> `BYDAY`) for weekly series.
- **Termination Rules:** `never`, `until` (`DatePickerField` serialized as `UNTIL=YYYYMMDDT235959Z`), and `count` (1–500 -> `COUNT=N`).
- **Round-Trip Parsing:** `parseRRuleDetails` preserves existing `parseRRuleToFormState` unit-test compatibility while also hydrating `recurrenceInterval` and `recurrenceUntil` cleanly in Edit mode.
- **Live Server Preview:** Tapping **Preview Upcoming Dates** calls `POST /api/calendar/recurrence/preview` via `hrmsApi.previewCalendarRecurrence` and formats the next 6 computed server occurrences in the selected event timezone.

## 2. Three-Scope Mutations Preserved

- **Edit (`PUT /api/calendar/events/:id`):** Exposes `'this_occurrence'`, `'this_and_following'`, and `'entire_series'` alongside `occurrenceDate`, preserved in component state even across `409 SCHEDULING_CONFLICT` retry with `"Schedule Anyway (Override)"`.
- **Delete (`DELETE /api/calendar/events/:id`):** Exposes `'this_occurrence'`, `'this_and_following'`, and `'entire_series'` in the confirmation modal alongside `occurrenceDate`.
- **Cancel (`POST /api/calendar/events/:id/cancel`):** Preserves the backend cancel contract (`'this_occurrence'` vs `'all_occurrences'` series cancel) plus optional cancellation `reason` and `note`, without misrepresenting unsupported mid-series cancel splits.
