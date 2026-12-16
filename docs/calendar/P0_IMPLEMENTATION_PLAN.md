# MasterHRMS Calendar Module — P0 Implementation Plan
## Calendar Security, Tenant Isolation & Data Integrity Remediation

**Date:** 2026-12-16  
**Branch / Tree State:** `main` (existing user uncommitted Mail/iCloud changes preserved; zero unrelated modifications)  
**Policy:** Local implementation & testing only. Zero `git push`, zero Vercel deployment, zero production DB mutations.

---

## 1. Repository Reconciliation & Verified Findings

Direct source inspection confirmed and refined the forensic audit findings across `server/` and `mobile-app/`:

1. **Product & Entitlement Architecture Boundary:**
   - Core Calendar, Booking Pages, Room/Resource Booking, Standard Video Conferencing, Advanced Reminders, Conflict Checks, Audit Logs, and ICS Export have **no plan-tier lock** and **no paid Calendar Suite gate**.
   - **Defect found:** `/api/calendar/google-sync` and `/api/calendar/google-sync/status` in `server/src/routes/calendar.routes.ts:3127-3131` call `requireEntitlement("google-workspace")` instead of `requireEntitlement("google-calendar")`. Only the three external provider integrations (`google-calendar`, `outlook-calendar`, `ios-calendar`) are separately purchasable add-ons; `tenant-productivity-oauth.routes.ts:636-651` uses a manual `tenantAddon` query instead of `checkTenantEntitlement`.
2. **RBAC & Permission Namespace Mismatch (P0.1, P0.2, P0.7):**
   - `server/src/lib/hrm-permissions-catalog.ts` seeds `hrm.events.*` (`view_calendar`, `view`, `create`, `edit`, `delete`, `manage`, `manage_all`, `manage_own`, `manage_status`) and `hrm.meetings.*`, while `hrCollaborationRouter` (`hr-collaboration.routes.ts:17`) passes `allowedPermissions: ["hrm.calendar", "hrm.todo", "hrm.collaboration"]` and `permission-matcher.ts:20` omits `"calendar"`/`"calendars"` from the `["meetings", "events", ...]` alias group.
   - `calendar.routes.ts` applies `requireAuth, resolveTenantContext` (`L118`) with hardcoded role checks in some handlers and **no authorization checks at all** on:
     - `POST/PUT/DELETE /api/calendar/categories` (`L208-315`)
     - `GET/POST/PUT/DELETE /api/calendar/bookings/types*` (`L3140-3190`)
     - `GET /api/calendar/bookings/appointments` & `POST .../cancel` (`L3193-3225`)
     - `GET/PUT /api/calendar/conferencing/providers*` (`L3232-3257` — handles tenant Vault credentials!)
     - `POST /api/calendar/reminders/process-due` (`L3115`)
   - Public booking routes (`/api/calendar/public/bookings/*`, `L57-116`) have no rate limiting and do not validate active tenant existence before slot/booking operations.
   - **Role Parity Defects:** `DELETE /api/calendar/events/:id` (`L2544`) blocks `hr_admin`; `POST/DELETE /events/:id/share` (`L2629, L2748`) blocks `tenant_admin`; Custom Tenant Roles & explicit `DENY` overrides (`UserPermissionOverride`) are ignored across `/api/calendar/*`.
3. **Privacy & Visibility Leaks (P0.4):**
   - `GET /api/calendar/events` (`L558`) allows `super_admin` and `tenant_admin` to view every employee's `visibility: "private"` events, and (`L696-764`) exposes every employee's personal `WorkspaceTodo` items to `hr_admin` / `tenant_admin`.
   - `CalendarService.getEvents` (`server/src/services/calendar.service.ts:619-796`, backing `/hr/calendar/events` and `/me/calendar/events`) also has `if (!isHR)` on `workspaceTodo`, leaks private events when `isHR` is true, and conversely drops `visibility: "organization"`, `shares`, `status: { not: "cancelled" }`, and team-scoped events on `/me/calendar/events`.
4. **Multi-Tenant Client Isolation (P0.3):**
   - `calendar.routes.ts`, `calendar-conflict.service.ts`, and `calendar-audit.service.ts` already use the tenant-scoped `prisma` proxy.
   - `BookingConferencingService` (`booking-conferencing.service.ts:27-29`) uses `rawPrisma || proxiedPrisma` globally for both public and authenticated calls instead of using `getTenantDb()` for authenticated requests and explicitly scoped `rawPrisma` + active-tenant verification only for public endpoints.
   - `CalendarSyncService` (`calendar-sync.service.ts:4`) uses `rawPrisma || prisma` unconditionally without preferring `getTenantDb()` when a matching tenant ALS context is present, and does not verify `participantUserIds` belong to `tenantId`.
   - `CalendarReminderScheduler` (`calendar-reminder.scheduler.ts:1`) intentionally uses `rawPrisma` for cross-tenant cron execution, and requires fixes for `"both"` channel failure marking (`L358`), double-incremented `dispatchedCount++` (`L382`/`L429`), and `isTrash: false` filtering on `WorkspaceTodo`.
5. **Critical Data Integrity Bugs (P0.5, P0.6):**
   - `PUT /api/calendar/events/:id` (`calendar.routes.ts:2018-2069`) uses raw `id` (`rec-{masterId}-{ts}`) instead of `existing.id` inside `$transaction` updates/deletes for full-series edits (`P2025` error), and fails to validate that `derivedOccurrenceDate` genuinely belongs to the master series before creating/modifying occurrence exceptions.
   - `CalendarSyncService.upsertLinkedCalendarEvent` (`calendar-sync.service.ts:105-141`):
     - `calendarEventReminder.create` passes nonexistent fields `tenantId`, `userId`, `remindAt` (actual Prisma model `CalendarEventReminder` has `eventId`, `minutesBefore`, `channel`, `status`, `customScheduledAt`).
     - `calendarEventShare.createMany` omits required non-nullable `sharedBy`.
     - `.catch(() => {})` silently swallows validation/constraint failures, and parent + children are not wrapped in a transaction.
6. **Mobile Endpoint Defect (P0.8):**
   - `mobile-app/services/hrms-api.ts:3499-3502` `getMyMeetings()` calls `'/api/hr/meetings'` (returns `403` for standard employees) instead of `'/api/v1/me/meetings'`, which is verified to return compatible `Meeting` rows for `EssMeetingsPanel`.
7. **Prisma Schema & Migrations (P0.9):**
   - All columns required for P0 (`CalendarEvent`, `CalendarEventShare.sharedBy`, `CalendarEventReminder.minutesBefore/channel/status/customScheduledAt`) already exist in `server/prisma/schema.prisma`. Zero schema edits or destructive migrations are needed for P0.

---

## 2. Implementation Order & Exact File Ownership

| Stage | Target File(s) | Planned Changes | Risk & Mitigation |
|---|---|---|---|
| **1. Authorization & Permission Helper** | `server/src/lib/permission-matcher.ts`<br>`server/src/lib/calendar-auth.ts` (new)<br>`server/src/routes/hr-collaboration.routes.ts` | Add `"calendar"`, `"calendars"`, and `"todo"`, `"todos"` aliases preserving existing `hrm.events.*` / `hrm.meetings.*` grants; create centralized `resolveCalendarActor()` & `requireCalendarPermission()` middleware loading `UserRoleAssignment`, `WorkspaceRole`, active `UserPermissionOverride` (`DENY` overrides win), and `resolveUserSecurityContext` (team/department scope) without duplicating DB queries unnecessarily; align `hrCollaborationRouter` allowed permissions to include `hrm.events`. | Low risk: existing admin & employee grants preserved while enabling custom tenant roles and `DENY` overrides. |
| **2. Admin Protection, Public Rate Limiting, Role Parity, Visibility & Recurrence** | `server/src/routes/calendar.routes.ts` | Protect `/categories*` (POST/PUT/DELETE), `/bookings/types*`, `/bookings/appointments*`, `/conferencing/providers*`, and `/reminders/process-due`; add IP rate limiters + active tenant validation to `/public/bookings/*`; fix `requireEntitlement("google-calendar")` on `/google-sync*`; unify `tenant_admin` / `hr_admin` / custom role parity on `PUT` / `DELETE` / `share` / `cancel`; enforce strict private event & private `WorkspaceTodo` isolation + `team` manager/dept visibility; fix `PUT /events/:id` (`existing.id` + occurrence verification) and validate `roomId` / `recipientId` tenant boundaries. | Moderate complexity: carefully test all `rec-*` single occurrence, full series, and malformed/cross-tenant cases via unit/integration tests. |
| **3. Composite Feed, Tenant DB Scoping, Sync & Reminder Integrity** | `server/src/services/calendar.service.ts`<br>`server/src/services/booking-conferencing.service.ts`<br>`server/src/services/ecosystem/calendar-sync.service.ts`<br>`server/src/services/calendar-reminder.scheduler.ts` | Align `CalendarService.getEvents` visibility & private Todo rules with `/api/calendar/events` (enforce private isolation, expand org/shared events on `/me/calendar/events`, filter `status: { not: "cancelled" }`); use `getTenantDb()` for authenticated calls in `BookingConferencingService` and explicit tenant checks on public booking methods; fix `CalendarSyncService` transactional writes (`sharedBy`, valid `CalendarEventReminder` fields, tenant participant validation, structured error logging, no silent `.catch(() => {})` masking); fix `"both"` channel & `dispatchedCount` in `CalendarReminderScheduler` + `isTrash: false` on Todos. | Low risk: existing callers (`projects`, `leave`, `crm`, `helpdesk`) keep identical signatures while invalid writes fail fast inside `$transaction`. |
| **4. Mobile Employee Endpoint** | `mobile-app/services/hrms-api.ts` | Update `getMyMeetings()` from `'/api/hr/meetings'` to `'/api/v1/me/meetings'`. | Very low risk; payload fields (`id`, `title`, `startTime`, `location`, `meetingUrl`, `room.name`, `status`) already match `EssMeetingsPanel`. |
| **5. P0 Regression Tests & Reports** | `server/src/tests/calendar-p0.test.ts` (new)<br>`docs/calendar/P0_*.md` (5 deliverables) | Comprehensive Vitest suite covering RBAC & custom roles (`DENY`/`ALLOW`), admin endpoint lockouts, cross-tenant IDOR blocking, private event & HR Todo privacy, recurrence series edits + invalid/cross-tenant `rec-*` IDs, `CalendarSyncService` reminder/share transactional writes, Mobile `getMyMeetings()` contract, and mandatory billing/entitlement boundary assertions (Core + Booking + Conferencing free; only `google-calendar`, `outlook-calendar`, `ios-calendar` gated). | Verify TypeScript across `server`, `CMS`, and `mobile-app` + full `npm test`. |
