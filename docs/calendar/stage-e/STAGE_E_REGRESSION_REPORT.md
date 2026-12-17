# MASTERHRMS Calendar Stage E — Regression Report

**Date:** 2026-12-17  
**Baseline Suite:** Pre-Stage D Mobile Calendar Stabilization Suites (`mobile-app/tests/calendar-utils.test.mjs`, `calendar-reminder-preservation.test.mjs`, `calendar-deep-links.test.mjs`, `calendar-event-contract.test.mjs`)

---

## 1. Regression Results (`13 / 13` Baseline Assertions Green)

| Test Suite | Tests | Result | Evolution Note |
|---|---|---|---|
| `calendar-utils.test.mjs` | 5 | **5 / 5 PASS** | Exact `@db.Date` UTC-midnight preservation, multi-day expansion, 4-key `parseRRuleToFormState`, `mergeCalendarEvents`, and `resolveEffectiveTimeZone` preserved without breaking changes. |
| `calendar-reminder-preservation.test.mjs` | 2 | **2 / 2 PASS** | `preserveSecondaryReminders` and `normalizeCalendarConflicts` verified unchanged. |
| `calendar-deep-links.test.mjs` | 3 | **3 / 3 PASS** | Protected `/sheets` routing, `resolveCalendarDeepLink`, and notification deep links pass alongside Stage E full-URL/scheme support. |
| `calendar-event-contract.test.mjs` | 3 | **3 / 3 PASS** | `HrMeetingsPanel`, `calendar-event-form`, and `calendar-event-detail` pass. Line 27 was upgraded from checking the Pre-Stage D workaround `preserveSecondaryReminders(` inside `calendar-event-form.tsx` to asserting `<CalendarReminderEditor` + `validateCalendarEventDraft(` because Stage E replaced single-reminder toggling with full multi-reminder editing. |

## 2. Unrelated Workspace Health

- Zero changes made to non-Calendar screens (`payroll`, `attendance`, `chat`, `crm`, `projects`, `server/`, `CMS/`).
- Pre-existing unrelated TypeScript errors (`166` lines total, centered in `operations-panels.tsx`, `app/apps/mail.tsx`, `manager-and-parity-panels.tsx`) were left untouched cleanly.
