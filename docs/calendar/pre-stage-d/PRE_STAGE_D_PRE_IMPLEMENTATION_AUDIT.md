# MasterHRMS Calendar — Pre-Stage D Pre-Implementation Audit

**Date:** 2026-12-16  
**Branch:** `main`  
**Execution Scope:** `CAL-DEF-001` through `CAL-DEF-020` Remediation & Platform Stabilization Only  
**Database Target:** Remote Supabase (`DATABASE_URL`); `TEST_DATABASE_URL` = `UNSET` (zero writes to remote DB)

---

## 1. Git Baseline & Preserved Working Tree

- Current branch: `main`
- Existing modified/untracked files recorded prior to Pre-Stage D edits:
  - `CMS/`: 8 modified files (`marketplace/page.tsx`, `tenant-addon-storefront.tsx`, `email-quick-connect.tsx`, `user-email-accounts-settings.tsx`, `PlatformIntegrationsStudio.tsx`, `addon-navigation.ts`, `email-provider-presets.ts`, `navigation-resolver.ts`)
  - `mobile-app/`: `services/hrms-api.ts`
  - `server/src/`, `server/dist/`, `docs/calendar/`: Stage A/B/C/QA baseline + mail module files.
- **Preservation Rule:** All unrelated user modifications (including Mail/iCloud/Add-on changes) remain untouched.

---

## 2. Initial Verification Baseline

- `server` `npx tsc --noEmit`: `0` errors
- `server` Vitest: `19/19` files, `97/97` tests passed (`51/51` Calendar + `46/46` Mail)
- `CMS` `npx tsc --noEmit`: `0` errors
- `CMS` ESLint (5 Calendar/Meetings files): `65` issues (`46` errors, `19` warnings)
- `mobile-app` `npx tsc --noEmit`: Exit `2` (`components/hr/enterprise-addon-panels.tsx(380,64): error TS1382`)
- Frontend/Mobile test suites: `0` files (`package.json` includes `typescript`/`eslint`, no Jest/Vitest; Node.js `v24.x` supports built-in `node:test`)

---

## 3. Confirmed Root Causes Entering Remediation

1. **P0 Security (`CAL-DEF-001`–`003`):**
   - `TodoService.updateTaskStatus` (`todo.service.ts:340-360`) updates `workspaceTodo`/`meetingActionItem` by `{ id, tenantId }` without `userId`/`employeeId` ownership; `hr-collaboration.routes.ts:365-373` hardcodes `isHR=true` with overly broad `hrm.*` permission bypass.
   - `collectAuthorizedExportEvents` (`calendar.routes.ts:3838-3943`) leaks all employee `WorkspaceTodo` items to Admin exports, omits `actor.isExplicitlyDenied("hrm.events.view")`, uses substring `description.contains(userId)`, misses `team` visibility & `[SharedWith:]` & prior recurring masters, and misses `isTrash`/`isArchived`.
   - `CalendarExportService` (`calendar-export.service.ts:200,212,217,300-308`) lacks CR/LF stripping on `URL:`/`RRULE:`/`ORGANIZER:` and formula neutralization on Google CSV cells.
2. **P1 Backend (`CAL-DEF-004`–`010`, `018`, `020`):**
   - Verified gaps in conferencing admin guard, sync stub honest status, booking conflict/concurrency & normalized DB limitation, recurrence `DELETE`/`PUT`/`cancel`/`RSVP` scopes + `schema.prisma:5898` cascade limitation, share `Employee.id` vs `User.id` resolution & HR `recipientIds` drop, `calendar-auth.ts` explicit `DENY` index-0 check & `isHR: false` role leak, subscription exemption for `/api/calendar/public`, validation/PII minimization, and query batching.
3. **Web & Mobile Stabilization (`CAL-DEF-011`–`017`, `019`):**
   - Web `/book` copy link, `GET /events/:id` detail hydration, UUID share display, UTC bucketing, Edit recurrence/`allDay`, Chat/Pusher/Socket cache keys, swallowed 403, 65 ESLint issues, `WorkspaceShell.tsx` & `mail-utility-panel.tsx`.
   - Mobile `TS1382`, `HrMeetingsPanel` organizer payload, conflict `{ attendeeConflicts, roomConflict }` shape + RBAC override, push deep links (`/hr/calendar`, `/me/meetings`), cold-start `GET /events/:id`, duplicate `mergeCalendarEvents`, `ErrorState` bubbling, multi-reminder & recurrence edit preservation, IST/`@db.Date` shift, chip & recipient pagination/search, `/sheets/*` guard.
