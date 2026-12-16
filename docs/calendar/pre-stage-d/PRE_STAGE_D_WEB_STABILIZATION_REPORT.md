# MasterHRMS Calendar — Pre-Stage D Web Stabilization Report (`CAL-DEF-011`, `012`, `013`, `014`, `019`)

**Date:** 2026-12-16  
**Workspace:** `CMS/`  
**Status:** FIXED LOCALLY & VERIFIED (`tsc=0`, ESLint errors=`0`, CMS tests=`14/14` passed)

---

## 1. Booking Link Fix & Stage D UI Boundary (`CAL-DEF-011`)

- Updated `CMS/src/app/(workspace)/hr/meetings/page.tsx` (`publicPath`): replaced raw JSON API path `/api/calendar/public/bookings/${tenantId || ":tenantId"}/${bt.slug}` with canonical user-facing URL `/book/${tenantId || ":tenantId"}/${bt.slug}`.
- Public `/book/[tenantId]/[slug]` App Router page creation intentionally remains in Stage D scope (zero Stage D UI additions performed in Pre-Stage D).

---

## 2. Single-Event Hydration, Share Envelope & Recipient Names (`CAL-DEF-012`)

- Created `CMS/src/lib/calendar-helpers.ts`:
  - `unwrapSharesResponse<T>(res)`: handles `{ success, data: { shares } }`, `{ data: [...] }`, `{ shares: [...] }`, and array responses.
  - `hasElevatedCalendarAccess(user, profile)`: mirrors backend RBAC roles (`admin`, `super_admin`, `tenant_admin`, `hr`, `hr_admin`, `hr_manager`) and permissions while respecting explicit `DENY`.
  - `isCompositeReadOnlyEvent(evt)`: identifies non-calendar composite projections (`holiday`, `leave`, `birthday`, `todo`, etc.).
- Updated `CMS/src/components/calendar/unified-calendar-app.tsx`:
  - Extended `CalendarShare` with `recipientName`, `recipientEmail`, `recipientAvatarUrl`.
  - Rendered `s.recipientName || s.recipientEmail || s.recipientId` in Details Modal Attendee list and CSV Export instead of raw UUIDs.
  - Wired `openEventDetails` to fetch `GET /api/calendar/events/${evt.id}` for native calendar events to hydrate full shares, reminders, timezone, and recurrence metadata cleanly.

---

## 3. Timezone Bucketing, Edit Recurrence/All-Day Controls & Conflict Scope (`CAL-DEF-013`)

- Added timezone-aware helpers in `CMS/src/lib/calendar-helpers.ts`:
  - `resolveDeviceTimeZone()`, `resolveEffectiveTimeZone()`, `getDateKeyInTimeZone()`, `isEventOnDayInTimeZone()`, `formatTimeInTimeZone()`, `parseRRuleToFormState()`.
  - Preserves `@db.Date` UTC-midnight all-day records without backward day-shifting in UTC-negative timezones, and spans multi-day ranges across all intermediate days.
- Replaced naive `e.startDate.startsWith(dayStr)` Month/Week/Day bucketing in `unified-calendar-app.tsx` with `isEventOnDayInTimeZone(e, dayStr, activeTimeZone)`.
- Replaced hardcoded `"Asia/Kolkata"` defaults with `resolveDeviceTimeZone()` / `resolveEffectiveTimeZone(...)`.
- Added `All-day event` checkbox and full Recurrence controls (`Frequency`, `End Condition`, `Repeat on Days`, `Until`, `Count`) to Edit Mode, hydrated from `parseRRuleToFormState(evt.recurrenceRule)`.
- Added `pendingRecurrenceScope` state so 409 Conflict Override (`Proceed Anyway`) retains the user's selected `"this_occurrence"` or `"all_occurrences"` scope.

---

## 4. Employee Composite 403 Fix, Error States, Shell Routes & ESLint Remediation (`CAL-DEF-014`, `019`)

- Fixed `hrCompositeEvents` in `unified-calendar-app.tsx` to use `/hr/calendar/events` only when `canReadHrComposite` (`hasElevatedCalendarAccess(user, profile)` && `mode !== "apps"` && not `/me`), preventing `403` errors for employees.
- Removed silent `catch { return []; }` error swallowing on `primaryEvents` and `hrCompositeEvents`; wired visible error banner with Retry + loading state using `isLoadingPrimary`.
- Guarded `isUserOwnerOrAdmin` with `!isCompositeReadOnlyEvent(selectedEvent)` so HR/Admins cannot see Edit/Cancel/Delete buttons on read-only Holiday/Birthday/Leave/Todo projections.
- Updated `CMS/src/components/layout/WorkspaceShell.tsx`: added `{ title: "Company Calendar", url: "/hr/calendar", group: "HRM Suite", icon: CalendarDays }` and added `"/tenant/calendar"` to `isTenantAdminOnlyRoute`.
- Updated `CMS/src/components/email/mail-utility-panel.tsx`: changed `eventVisibility` from invalid `"private" | "shared" | "public"` to canonical `"private" | "team" | "organization"`.
- Resolved all 46 ESLint errors across Calendar/Meetings files cleanly (`react-hooks/purity`, `react-hooks/set-state-in-effect`, `prefer-const`, `@typescript-eslint/no-explicit-any`, `react-hooks/exhaustive-deps` in `meetings/page.tsx`, unused vars, Next `Image` unoptimized avatar usage), leaving 0 errors (only 2 pre-existing `<img>` warnings in `meetings/page.tsx`).

---

## 5. Verification Results (CMS)

- `npx tsc --noEmit`: exit code `0` (`0` errors).
- `npx eslint` on Calendar/Meetings files: exit code `0` (`0` errors, `2` warnings in `hr/meetings/page.tsx`).
- `node --test`: `14/14` passed across `calendar-date-bucketing.test.ts`, `calendar-api-contract.test.ts`, `calendar-cache-invalidation.test.ts`, and `calendar-event-hydration.test.ts`.
