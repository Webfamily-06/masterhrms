# MASTERHRMS Calendar Stage E — Pre-Implementation Mobile Forensic Audit

**Date:** 2026-12-17  
**Workspace:** `mobile-app/` (`/Users/apple/Documents/hrms/mobile-app`)  
**Reference Baselines:** `P0`, `Stage A`, `Stage B`, `Stage C`, `Pre-Stage D` (`PRE_STAGE_D_MOBILE_STABILIZATION_REPORT.md`), and `Stage D` (`CONDITIONALLY COMPLETE — DOCUMENTED BLOCKERS REMAIN`)

---

## 1. Executive Summary & Environment Baseline

Before making any code edits in Stage E, the existing `mobile-app/` workspace (`Expo ~58.1.2`, `React Native 0.88.1`, `React 19.3.0`, `expo-router ~58.0.33`, `@tanstack/react-query ^5.108.4`) and Stage D reports were forensically audited.

### Baseline Health Observed
- **Pre-Stage D Tests (`node --test tests/*.mjs`):** `13 passed (13), 0 failed` (`calendar-utils.test.mjs`, `calendar-deep-links.test.mjs`, `calendar-event-contract.test.mjs`, `calendar-reminder-preservation.test.mjs`).
- **Pre-Stage D Calendar TS Status:** `0` Calendar/Meetings TS errors (`138` pre-existing unrelated errors reported in Pre-Stage D remain outside Calendar scope).
- **Pre-Existing Calendar ESLint Findings (`npx eslint utils/calendar.ts app/apps/calendar.tsx app/sheets/calendar-event-form.tsx app/sheets/calendar-event-detail.tsx`):** `11` total problems (`2` errors from `react-hooks/set-state-in-effect` at `calendar-event-form.tsx:209`, plus `Array<T>` and hook-dep warnings at `utils/calendar.ts:363,364,399` and `calendar-event-form.tsx:184,238,258`).
- **Device & Build Tooling:** `xcrun simctl` shows available iOS `27.2` simulators (e.g. `iPhone 18 Pro`, `iPhone 17`, Shutdown); `adb` is installed with `0` Android devices attached during Phase 0 check. `expo-calendar` and `@react-native-community/datetimepicker` are not installed; existing `DatePickerField`/`TimePickerField` (`/sheets/date-picker`, `/sheets/time-picker`), `expo-notifications`, `expo-haptics`, `expo-sharing`, `expo-file-system`, `expo-linking`, and `expo-web-browser` are available.

---

## 2. Verification of Previously Identified Mobile Issues (What Is Already Fixed vs Still Open)

| # | Known Issue From Pre-Stage D Audit | Verified Pre-Stage E State | Exact Evidence |
|---|---|---|---|
| **1** | **Week view missing** | **STILL MISSING** | `calendar.tsx:50` defines `CalendarViewMode = 'day' \| 'month' \| 'year' \| 'all'` (no `'week'` timeline). |
| **2** | **Multi-day & overnight event form limitations** | **STILL MISSING / BROKEN** | `calendar-event-form.tsx:149` only tracks single `date` (`endDate` omitted); `line 393` rejects `endTime.trim() <= startTime.trim()`. |
| **3** | **Recurrence hidden during Edit** | **PARTIALLY FIXED** | `calendar-event-form.tsx:203-207, 807` now shows recurrence in Edit mode, but lacks `INTERVAL`, `untilDate`, `POST /api/calendar/recurrence/preview`, and `'this_and_following'` scope. |
| **4** | **Recurrence scope hardcoded to `this_occurrence`** | **PARTIALLY FIXED / INCOMPLETE** | `calendar-event-form.tsx:168` & `calendar-event-detail.tsx:69` only offer `'this_occurrence'` & `'all_occurrences'` (no `'this_and_following'`; `cancelCalendarEvent` lacks `reason`/`note` and `'this_and_following'`; `UpdateCalendarEventPayload` lacks `'this_and_following'` / `'entire_series'`). |
| **5** | **Only first reminder edited** | **PARTIALLY FIXED / INCOMPLETE** | `preserveSecondaryReminders` (`utils/calendar.ts:395`) passively preserves `existing[1..]`, but Mobile UI only lets users edit `reminders[0]`, lacks add/remove/custom absolute `customScheduledAt` editing, and hides channel delivery status (`dispatchedAt`, `channelStatus`). |
| **6** | **Missing attendee/share list in detail view** | **PARTIALLY FIXED** | `calendar-event-detail.tsx:394-411` lists attendees (`recipientName || recipientEmail || recipientId`), but lacks owner share add/revoke controls directly in Detail sheet and lacks `.ics` download/share. |
| **7** | **Recipient selection limits** | **PARTIALLY FIXED** | `calendar-event-form.tsx:250, 285` queries `?q=` and paginates dynamically via `recipientLimit += 25`; search + load-more UX can be extracted cleanly with avatar/selection chips. |
| **8** | **Year and Month navigation edge cases** | **OPEN DEFECTS** | (a) `calendar.tsx:105` starts `windowStartIso` on `Jan 1` of `visibleYear`, dropping leading December days of `visibleYear - 1` during January edge weeks; (b) Month grid cells (`L749`) truncate at 3 dots with no `+N` indicator or day-specific agenda sheet access. |
| **9** | **Date and timezone handling** | **MOSTLY FIXED / GAPS REMAIN** | `utils/calendar.ts` implements `resolveEffectiveTimeZone`, `getDateKeyInTimeZone`, `@db.Date` preservation, and `expandEventDateKeys`. Gaps: `calendar.tsx:79` lacks a viewer IANA timezone selector, `calendar-event-form.tsx` lacks a form timezone picker, `calendar.tsx:86` caches `todayKey` without midnight/foreground tick, and `utils/calendar.ts:170` formats times without explicit viewer `timeZone`. |
| **10** | **Cold-start notification hydration** | **INCOMPLETE** | `push-notifications.ts:876, 951` resolves deep links via `resolveCalendarDeepLink`, and `calendar-event-detail.tsx:60` fetches `GET /api/calendar/events/:id`; however `calendar.tsx` ignores `?eventId=` / `?date=` query params cleanly AND `_layout.tsx:92` drops cold/logged-out notification deep links on `/auth/login` redirect! |
| **11** | **Deep-link access and role mapping** | **MOSTLY FIXED / GAPS REMAIN** | `_layout.tsx:83, 100` guards `/apps`, `/hr`, `/ess`, `/sheets`, EXCEPT `getCompositeCalendarEvents` (`hrms-api.ts:1024`) falls back to `/v1/me` on `403 RBAC_EXPLICIT_DENY`, and `calendar.tsx` shows no explicit Permission Denied UI when `hrm.events.view` is denied; `calendar-event-form.tsx:296` wrongly lets unprivileged employees see `"Schedule Anyway"` when creating events (`!isEditMode`). |
| **12** | **Duplicate event merging** | **FIXED IN UTILITY** | `mergeCalendarEvents` (`utils/calendar.ts:443`) deduplicates `id` and `sourceDomain:sourceId` and passes `calendar-utils.test.mjs`. Still verify recurring instance/composite dedupe consistency. |
| **13** | **Error states and retry handling** | **PARTIALLY FIXED** | `calendar.tsx:989, 1016` renders error banner and `ErrorState`, and `getCompositeCalendarEvents` throws on 5xx/network errors; however Detail/Edit sheets show `"Event Not Found"` even on 403/500 errors, and Offline cached stale banner is missing in Calendar UI. |

---

## 3. Additional Critical Gaps vs Stage D Web Baseline

1. **Hourly Week & Day Grids Absent:** Day view is a flat chronological card list (`calendar.tsx`), missing the 24-hour vertical timeline, All-Day header rail, now-time line, overnight segment clipping, and hourly tap-to-create.
2. **Proactive Check Conflicts & Conferencing Honesty Missing:** `hrms-api.ts` omits `POST /api/calendar/check-conflicts`, `GET /api/calendar/conferencing/providers`, and `POST /api/calendar/conferencing/rooms`. Event form exposes a raw URL input rather than live `Jitsi` / configured provider room provisioning with `PROVIDER_NOT_CONFIGURED` / `isSimulated` readiness states.
3. **Calendar Realtime Event Subscriptions Missing (`chat-realtime.ts` & `chat-realtime-provider.tsx`):** `SERVER_EVENTS` only listens to `'meeting:upcoming:sync'` (invalidating only `['chat-upcoming-meetings']`). None of `calendar:reminder-due`, `calendar:event-shared`, `calendar:event-revoked`, `calendar:event-unshared`, `calendar:rsvp-updated`, `calendar:event-updated`, `calendar:event-cancelled`, `calendar:event-deleted`, `calendar:deleted`, `calendar:synced`, or `leave:updated` are subscribed or invalidating Mobile Calendar / Meetings queries!
4. **Meetings & ESS Action Items Missing Parity (`ess-parity-panels.tsx` & `enterprise-addon-panels.tsx`):** `EssMeetingsPanel` renders a read-only flat list without organizer/attendees/agenda, join button readiness, inline RSVP (`POST /api/v1/me/meetings/:id/rsvp`), or Action Items tab (`GET /api/v1/me/meetings/action-items`, `PATCH /api/v1/me/meetings/action-items/:id`). `HrMeetingsPanel` lacks booking types / appointments / conferencing readiness inspection and cross-invalidates only `['hr-meetings-list']`.
5. **Public Booking Mobile Route Absent:** No `/book/[tenantId]/[slug]` screen exists in `mobile-app/app/book/[tenantId]/[slug].tsx`, and `hrms-api.ts` has no unauthenticated `skipAuth: true` booking client functions.

---

## 4. Schema & Governance Boundaries Preserved

- Zero changes to `server/prisma/schema.prisma`, backend architecture, or `.env` files.
- All built-in Calendar, Rooms, Public Booking, Standard Conferencing (`jitsi`), Reminders, Recurrence, and `.ics` Export features remain accessible without external add-on gating (`google-calendar` / `outlook-calendar` / `ios-calendar` remain separate external integrations deferred to Stage F/beyond).
