# MasterHRMS Calendar — Pre-Stage D Mobile Stabilization Report (`CAL-DEF-015`, `016`, `017`, `019`)

**Date:** 2026-12-16  
**Workspace:** `mobile-app/`  
**Status:** CALENDAR REMEDIATION COMPLETE (`0` Calendar/Touched TS Errors; `13/13` Mobile Tests Passed; Pre-existing Unrelated TS Errors Documented)

---

## 1. Build Unblock (`TS1382`), `HrMeetingsPanel` & Conflict Handling (`CAL-DEF-015`)

- Fixed `TS1382` JSX parse error in `mobile-app/components/hr/enterprise-addon-panels.tsx` (`->` wrapped cleanly as `{'->'}`).
- Fixed `HrMeetingsPanel` create mutation: resolves caller/tenant active `Employee.id` for required `organizerId` and sends `meetingDate`, `startTime`, `endTime`, and `meetingUrl` rather than sending the broken `{ title, scheduledAt }` payload that caused HTTP 400.
- Implemented `normalizeCalendarConflicts` in `mobile-app/utils/calendar.ts` and integrated into `mobile-app/app/sheets/calendar-event-form.tsx` so structured `{ attendeeConflicts, roomConflicts }` 409 payloads render all overlapping attendees/rooms cleanly alongside legacy conflict arrays.
- Added `canOverrideConflicts` guard (`hrAccess || owner || create`) on `"Schedule Anyway"` override action and preserved `editRecurrenceScope` across 409 override retries.

---

## 2. Deep Links, Cold-Start Hydration, Dedup & Error Reachability (`CAL-DEF-016`)

- Implemented `resolveCalendarDeepLink(rawPath, canUseHrRoutes)` in `mobile-app/utils/calendar.ts` and wired into `mobile-app/services/push-notifications.ts` and `mobile-app/components/notifications/reanimated-notifications-center.tsx`:
  - `/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar` -> `/apps/calendar`
  - `/me/meetings`, `/meetings` -> `/ess/meetings`
  - `/hr/meetings` -> `/hr/meetings` (or `/ess/meetings` when HR mode unavailable)
- Added `hrmsApi.getCalendarEvent(id)` (`GET /api/calendar/events/:id`) in `mobile-app/services/hrms-api.ts` and wired React Query hydration into both `calendar-event-detail.tsx` and `calendar-event-form.tsx` so cold deep links and Stage B details (`shares` with `recipientName`/`recipientEmail`, `reminders`, `recurrenceRule`) load reliably.
- Updated `mergeCalendarEvents` in `mobile-app/utils/calendar.ts` to deduplicate across both `id` and `sourceDomain:sourceId`.
- Fixed `hrmsApi.getCompositeCalendarEvents` to propagate non-403/401 errors instead of swallowing them to `[]`, and updated `app/apps/calendar.tsx` so `primaryQuery.isError` or `compositeQuery.isError` always surfaces `ErrorState` (when empty) or a visible Retry banner (when partial data is present).

---

## 3. Timezone, `@db.Date`, Reminders, Recurrence, Categories & Route Auth Guard (`CAL-DEF-017`, `019`)

- Added `isValidIanaTimeZone`, `resolveDeviceTimeZone`, `resolveEffectiveTimeZone`, `getDateKeyInTimeZone`, `expandEventDateKeys`, and `parseRRuleToFormState` in `mobile-app/utils/calendar.ts`.
- Eliminated `'Asia/Kolkata'` hardcoding in `calendar-event-form.tsx` in favor of `resolveEffectiveTimeZone(editingEvent?.timezone, tenantTimeZone)`.
- Fixed `@db.Date` UTC-midnight all-day date shifting across UTC-negative timezones in `getEventDateKey`, `expandEventDateKeys`, and `buildGoogleCalendarUrl`.
- Added `preserveSecondaryReminders` so editing a multi-reminder event on Mobile retains all secondary/custom reminders instead of deleting them.
- Enabled editing Recurrence (`recurrenceFreq`, `recurrenceWeekdays`, `recurrenceEndType`, `recurrenceCount`) and scoped updates (`this_occurrence` vs `all_occurrences`) in `calendar-event-form.tsx`, plus scoped Cancel/Delete in `calendar-event-detail.tsx`.
- Added `hrmsApi.getCalendarCategories()` integration in `app/apps/calendar.tsx` and removed static array truncation limits (`.slice(0, 14)` on categories; progressive `"Show more organization members..."` + backend `?q=` search on recipients).
- Added `/sheets` prefix protection to `isProtectedPrefix` in `mobile-app/app/_layout.tsx`.

---

## 4. Verification Results (`mobile-app/`)

- `node --test`: `13/13` passed (`calendar-utils.test.mjs`, `calendar-deep-links.test.mjs`, `calendar-reminder-preservation.test.mjs`, `calendar-event-contract.test.mjs`).
- `npx tsc --noEmit` in `mobile-app/`: **0 errors** in all modified Calendar/Meetings/Notifications/Push/Layout files (`CAL-DEF-015` `TS1382` unblocked). Pre-existing non-calendar TypeScript errors remain outside this remediation scope: `138` total (`operations-panels.tsx`: `103`, `services/hrms-api.ts` non-calendar lines 3673–4024: `16`, unrelated panels in `enterprise-addon-panels.tsx` lines 101+: `10`, `manager-and-parity-panels.tsx`: `6`, `talent-org-panels.tsx`: `2`, `app/apps/mail.tsx`: `1`).
