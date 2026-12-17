# MASTERHRMS Calendar Stage E — Multiple Reminders & Delivery Status Report

**Date:** 2026-12-17  
**Files:** `mobile-app/components/calendar/calendar-reminder-editor.tsx`, `mobile-app/app/sheets/calendar-event-detail.tsx`, `mobile-app/utils/calendar.ts`

---

## 1. Multi-Reminder Editor (`CalendarReminderEditor`)

- Replaces the Pre-Stage D single-reminder toggle (`reminders[0]` only) with full array management (`reminders[]`).
- **Actions:** Add multiple reminders, edit any reminder independently, or remove any reminder.
- **Timing Options:** Relative presets (`At start`, `5m`, `15m`, `30m`, `1h`, `2h`, `1d`) plus **Custom Time** (`DatePickerField maxDate={eventDate}` + `TimePickerField`, timezone-aware UTC ISO serialization via `zonedWallClockToUtcIso`, and optional `customLabel`).
- **Channels:** Per-reminder channel selector (`Email & App` -> `both`, `In-App` -> `in_app`, `Email` -> `email`).
- **Validation:** `validateCalendarEventDraft` rejects invalid, past, or post-start custom reminder timestamps before submission while keeping relative reminders intact.

## 2. Truthful Backend Delivery Badges

- `formatReminderDeliveryDisplay(rem)` inspects `status`, `dispatchedAt`, `channelStatus`, and `lastError`:
  - **`Delivered`:** Shown **only** when `status === 'dispatched' && Boolean(dispatchedAt)`.
  - **`Delivering`:** Shown when `status === 'processing'`.
  - **`Retrying`:** Shown when `status === 'retryable_failure'`.
  - **`Delivery failed`:** Shown when `status === 'failed'` (accompanied by `lastError` when present).
  - **`Scheduled`:** Shown for pending or unconfirmed reminders.
