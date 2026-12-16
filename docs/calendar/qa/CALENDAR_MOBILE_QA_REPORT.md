# MasterHRMS Unified Calendar — Mobile (`mobile-app/`) QA Report

**Audit Target:** `mobile-app/app/apps/calendar.tsx` (`1,378` LOC), `mobile-app/app/sheets/calendar-event-detail.tsx` (`574` LOC), `mobile-app/app/sheets/calendar-event-form.tsx` (`1,095` LOC), `mobile-app/utils/calendar.ts` (`284` LOC), `hrms-api.ts`, `push-notifications.ts`, `reanimated-notifications-center.tsx`, `navigation-registry.ts`, `app/_layout.tsx`, `components/hr/enterprise-addon-panels.tsx`, `ess-parity-panels.tsx`  
**Static Verification:**
- `mobile-app` `npx tsc --noEmit`: **FAIL — Exit `2` (`components/hr/enterprise-addon-panels.tsx(380,64): error TS1382: Unexpected token. Did you mean \`{'>'}\` or \`&gt;\`?`)**
- `mobile-app` Automated Tests: **`0` test/spec files found**
- Native Runtime Screenshots: **PENDING / BLOCKED** (requires isolated test DB + build repair)

---

## 1. Confirmed Mobile Defects

### High Severity (`P1`)
1. **`CAL-DEF-015` — TypeScript Compile Failure, Broken `HrMeetingsPanel` & Conflict Contract Mismatch:**
   - `components/hr/enterprise-addon-panels.tsx:380,64` fails TypeScript compilation (`TS1382`), breaking Mobile type checks.
   - `HrMeetingsPanel` (`lines 31-37`) fails 100% of meeting creations with HTTP `400` (`"Organizer is required."`).
   - `calendar-event-form.tsx:234-245` reads an array `conflicts` when the backend returns `{ attendeeConflicts, roomConflict }`, and displays `"Schedule Anyway"` override button to non-privileged users (causing `403`).
2. **`CAL-DEF-016` — Broken Deep Links, Cold-Start Detail Failure, Duplicate Merge & Unreachable Error State:**
   - `push-notifications.ts:843-885` and `reanimated-notifications-center.tsx:190-310` push unmapped routes `/hr/calendar` (routes to empty `[module].tsx`) and `/me/meetings` (routes to `+not-found`).
   - `calendar-event-detail.tsx:48-51` and `calendar-event-form.tsx:97-101` rely solely on in-memory React Query list cache instead of calling Stage B `GET /api/calendar/events/:id` — cold-start deep links fail to hydrate.
   - `mergeCalendarEvents` (`utils/calendar.ts:213-235`) produces duplicate entries for Projects, CRM, and Helpdesk events (`id` vs `event-${id}`).
   - `getCompositeCalendarEvents` (`hrms-api.ts:1000-1020`) swallows fetch errors, making `ErrorState` (`calendar.tsx:955`) unreachable.
3. **`CAL-DEF-017` — Recurrence/Reminder Data Loss on Edit, Hardcoded Timezones & Truncation:**
   - `calendar-event-form.tsx` hides recurrence controls in edit mode (`line 679`), hardcodes `this_occurrence` (`line 213`), and truncates reminders to `reminders[0]`, silently destroying additional reminders.
   - Hardcodes `timezone: 'Asia/Kolkata'` and submits offset-less timestamps `${date}T${time}:00` (`lines 310, 344`).
   - Truncates categories at 14 items (`line 191`) and eligible recipients at 12 without `?q=` search (`line 205`).
   - `getEventDateKey` (`utils/calendar.ts:54-60`) shifts `@db.Date` Holidays and Birthdays one day backwards in UTC-negative timezones.
   - `calendar.tsx:55` hardcodes 11 category filter chips, omitting `General Events`, `Candidate Onboarding`, `projects`, `crm`, `helpdesk`, and custom categories.

### Medium / Missing Parity (`P2`)
4. **`CAL-DEF-019` — Missing Mobile Route Guard, Jan Edge Overlap & Feature Gaps:**
   - `app/_layout.tsx:98-107` does not enforce role/permission checks for `/sheets/*` modal routes.
   - `calendar.tsx` January boundary weeks miss `visibleYear - 1` December events when scrolling edge dates.
   - Offline mutation actions are unguarded.
   - Missing Mobile capabilities vs Web/Spec: real-time calendar push/socket invalidation, ICS export/download, booking/conferencing management UI, and Week view.
