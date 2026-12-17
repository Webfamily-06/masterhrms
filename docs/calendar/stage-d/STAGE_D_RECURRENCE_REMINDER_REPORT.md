# MASTERHRMS Calendar Stage D — Recurrence & Reminder UI Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/components/calendar/calendar-event-modal.tsx`
- `CMS/src/components/calendar/calendar-detail-modal.tsx` (`CalendarRecurrenceScopeModal`)
- `CMS/src/components/calendar/calendar-reminder-editor.tsx` (`285` LOC)
- `CMS/src/lib/calendar-helpers.ts` (`buildRRuleString`, `parseRRuleInterval`, `parseRRuleToFormState`, `formatReminderDeliveryDisplay`)

---

## 1. Recurrence Rule Configuration & Preview

- **Supported Options Aligned to Backend `calendar-recurrence.service.ts`:**
  - Frequency: Does not repeat (`none`), `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`.
  - Repeat Interval (`INTERVAL=N`, `1..365`) parsed via `parseRRuleInterval` (while preserving exact 5-key return signature on `parseRRuleToFormState` for backwards test compatibility).
  - Weekday toggles (`BYDAY`: `MO`..`SU`) for weekly schedules.
  - End condition: `Never`, `Repeat Until Date` (`UNTIL=YYYYMMDDT235959Z`), or `Number of Occurrences` (`COUNT=1..500`).
  - Timezone explicitly bound to the selected IANA event timezone.
- **Live Recurrence Preview:** Selecting a repeating rule exposes **"Preview Occurrences"**, invoking `POST /api/calendar/recurrence/preview` and rendering server-computed dates before saving.

---

## 2. 3-Scope Recurring Event Mutations (`CalendarRecurrenceScopeModal`)

When editing, cancelling, or deleting an occurrence of a recurring series, Stage D preserves the backend's exact recurrence scope semantics without silent conversion:

| Operation | Scope Values Supported | Behavior |
|---|---|---|
| **Edit (`PUT /api/calendar/events/:id`)** | `this_occurrence`, `this_and_following`, `entire_series` | Sends selected `recurrenceScope` + `occurrenceDate` in request payload |
| **Cancel (`POST /api/calendar/events/:id/cancel`)** | `this_occurrence`, `entire_series` (+ optional cancellation note) | Preserves backend cancel scope without converting `this_occurrence` to full-series delete |
| **Delete (`DELETE /api/calendar/events/:id`)** | `this_occurrence`, `this_and_following`, `entire_series` | Remediated previous gap where `DELETE` omitted `recurrenceScope`; now passes selected scope + `occurrenceDate` cleanly |

---

## 3. Reminder UI & Honest Per-Channel Delivery Reporting

- **Relative & Absolute Reminders (`ReminderSectionEditor`):**
  - Supports multiple reminders per event via presets (`5m`, `15m`, `30m`, `1h`, `2h`, `5h`, `1d`) or custom absolute `customScheduledAt` date-time + optional `customLabel`.
  - Preserves `customScheduledAt` verbatim on edits rather than overwriting absolute schedules with calculated relative offsets.
  - Supports channel selection (`email`, `in_app`, `both`).
- **Truthful Delivery Status Display (`formatReminderDeliveryDisplay`):**
  - Only displays `"Delivered"` (`success`) when backend reports `status === "dispatched"` AND `dispatchedAt` is non-null.
  - Displays `"Retrying"` (`warning`) on `retryable_failure`, `"Delivery failed"` (`error`) on `failed`, `"Delivering"` on `processing`, and `"Scheduled"` when pending.
  - Renders channel-specific `emailStatus` and `inAppStatus` (`In-App: sent`, `Email: sent`, etc.) directly in `CalendarDetailModal`.

Verified via `calendar-stage-d-unit.test.ts` (validation, `buildRRuleString`/`parseRRuleInterval`, `formatReminderDeliveryDisplay`) and Playwright Scenario B (`06-calendar-create-modal.png` + 3-scope modal test).
