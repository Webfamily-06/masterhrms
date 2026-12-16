# MasterHRMS Calendar Module — P0 Security Regression Matrix

**Date:** 2026-12-16  
**Scope:** Authoritative post-P0 access control, tenant isolation, privacy boundary, and billing/entitlement boundary matrix verified in `server/src/lib/calendar-auth.ts`, `server/src/routes/calendar.routes.ts`, `server/src/routes/hr-collaboration.routes.ts`, and `server/src/services/calendar.service.ts`.

---

## 1. Role × Action Authorization Matrix

| Operation / Endpoint | Super Admin (in Tenant) | Tenant Admin | HR Admin | HR / HR Mgr | Manager | Employee | Custom Role (w/ `hrm.events.*`) | Explicit `DENY` Override |
|---|---|---|---|---|---|---|---|---|
| View own / org / shared events (`GET /api/calendar/events`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | **403 (`RBAC_EXPLICIT_DENY`)** if `hrm.events.view` denied |
| View `visibility: "team"` events | Yes (tenant-wide) | Yes (tenant-wide) | Yes (tenant-wide) | Own + dept/team peers | Own + dept/direct/subordinate chain | Own + same-dept peers only (other dept blocked) | Yes if `view_calendar` / `manage_all`, else team/dept scope | Honors `DENY` |
| View `visibility: "private"` events owned by **other** users | **NO** (strictly owner/shared only) | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** |
| View other employees' personal `WorkspaceTodo` items | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** |
| Create event (`POST /api/calendar/events`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | **403** if `hrm.events.create` denied |
| Edit / Cancel / Share / Audit non-private event | Yes | Yes (**fixed share parity**) | Yes (**fixed parity**) | Own or `edit` share | Own or `edit` share | Own or `edit` share (`403` for `view` share) | Yes if `manage` / `manage_all` / action perm | Honors `DENY` |
| Delete non-private event (`DELETE /api/calendar/events/:id`) | Yes | Yes | Yes (**fixed delete parity**) | Own only | Own only | Own only | Yes if `hrm.events.delete` / `manage_all` | **403** if `hrm.events.delete` denied even for owner |
| Manage Categories (`POST/PUT/DELETE /categories*`) | Yes | Yes | Yes | `403` (unless perm granted) | `403` | **`403`** (fixed!) | Yes if `hrm.events.manage*` / `event-types.manage` | Honors `DENY` |
| Manage Booking Types & Appointments (`/bookings/types*`, `/bookings/appointments*`) | Yes | Yes | Yes | `403` (unless perm granted) | `403` | **`403`** (fixed!) | Yes if `hrm.meetings.manage` / `hrm.events.manage*` | Honors `DENY` |
| View / Edit Conferencing Secrets (`GET/PUT /conferencing/providers*`) | Yes | Yes | **`403`** (protected!) | **`403`** | **`403`** | **`403`** (fixed!) | Only if `hrm.hr-settings.manage` / `meetings.manage` / `calendar.manage` | Honors `DENY` |
| Trigger Reminder Sweep (`POST /reminders/process-due`) | Yes | Yes | Yes | `403` | `403` | **`403`** (fixed!) | Yes if `hrm.hr-settings.manage` or valid `x-internal-cron-secret` | Honors `DENY` |
| Access `/api[/v1]/hr/calendar/events` (`hrCollaborationRouter`) | Yes | Yes | Yes | Yes | Yes | **`403`** | **Yes** (`hrm.events.*` now mapped!) | **403** if `hrm.events.view` denied |
| Access Employee Meetings (`/api/v1/me/meetings`) | Yes (if emp) | Yes (if emp) | Yes (if emp) | Yes | Yes | **Yes** (`mobile-app` fixed from `/api/hr/meetings`) | Yes (if emp) | N/A |

---

## 2. Multi-Tenant & Public Route Isolation Matrix

| Scenario | Enforcement Mechanism | Expected & Verified Behavior |
|---|---|---|
| Tenant B requests Tenant A event (`PUT`, `DELETE`, `audit-logs`, `export/ics`, `rec-*`) | `resolveTenantContext` + tenant-scoped `prisma` proxy + `{ tenantId }` lookup | Returns `404 Event not found` |
| Tenant A tries sharing event with Tenant B `recipientId` (`POST /events`, `PUT /events`, `POST /share`) | Explicit `prisma.user` (`profile: { tenantId }`) & `prisma.employee` (`tenantId`) validation | Returns `400 CROSS_TENANT_SHARING_FORBIDDEN` |
| `CalendarSyncService` called with mixed-tenant `participantUserIds` | `filterTenantParticipantIds` checks `profile`/`employee` within `tenantId` | Excludes cross-tenant IDs before writing `CalendarEventShare` |
| Public booking request against suspended or nonexistent tenant (`/public/bookings/:tenantId/...`) | `assertActivePublicTenant` (`tenant.status !== "suspended"`) + IP sliding rate limiters (`60/min` read, `15/min` write) | Returns `404 TENANT_NOT_FOUND` (or `429` above limit) |

---

## 3. Billing & Add-on Entitlement Boundary Matrix

| Capability | Separate Add-on Required? | Subscription Plan Restriction? | Verified Implementation |
|---|---|---|---|
| Core Calendar (`GET/POST/PUT/DELETE /api/calendar/events`, recurrence, sharing, RSVP, export `.ics`) | **No** | **None (Included in all plans)** | Zero `requireEntitlement` middleware on core routes |
| Public Booking Pages & Appointment Scheduling (`/bookings/*`, `/public/bookings/*`) | **No** | **None (Included in all plans)** | Zero `requireEntitlement` middleware; gated by RBAC admin permission only |
| Conferencing Hub & Room Provisioning (`/conferencing/*`) | **No** | **None (Included in all plans)** | Zero `requireEntitlement` middleware; secrets gated by admin RBAC |
| `google-calendar` Sync & OAuth (`/api/calendar/google-sync*`, `/api/integrations/productivity/google-calendar/*`) | **Yes (`google-calendar`)** | None beyond normal subscription | Switched from `"google-workspace"` to `requireEntitlement("google-calendar")` |
| `outlook-calendar` OAuth (`/api/integrations/productivity/outlook-calendar/*`) | **Yes (`outlook-calendar`)** | None beyond normal subscription | Uses `"outlook-calendar"` add-on entitlement (`tenant-productivity-oauth.routes.ts`) |
| `ios-calendar` External Integration | **Yes (`ios-calendar`)** | None beyond normal subscription | Independent slug reserved cleanly without restricting Core Calendar or `.ics` export |
