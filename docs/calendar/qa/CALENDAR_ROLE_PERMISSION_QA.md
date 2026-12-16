# MasterHRMS Unified Calendar — Role, RBAC & Permission QA Report

**Audit Baseline:** P0 + P1 Stage A + Stage B + Stage C  
**Authoritative Security Module Audited:** `server/src/lib/calendar-auth.ts`, `server/src/routes/calendar.routes.ts`, `server/src/routes/hr-collaboration.routes.ts`, `server/src/routes/me-collaboration.routes.ts`, `server/src/middleware/hr-rbac.middleware.ts`, `server/src/services/todo.service.ts`

---

## 1. Security Model & Entitlement Boundary Check

### Non-Negotiable Billing & Plan Boundary
- Verified: Core Calendar, Booking endpoints, Rooms, Reminders, Recurrence, and Exports are **not gated** by any paid `calendar-pro` or `PlanGuard` restriction.
- Verified: Only the 3 external sync add-ons (`google-calendar`, `outlook-calendar`, `ios-calendar`) remain separated as external integration add-ons.
- **Defect Found (`CAL-DEF-018`):** Global subscription middleware `requireActiveSubscription` (`server/src/index.ts:749`, `server/src/middleware/subscription.ts:7-20`) exempts `/api/public` and `/api/v1/public`, but **fails to exempt `/api/calendar/public`**. An unauthenticated external visitor works, whereas an authenticated user with an expired tenant subscription testing a public booking link receives `402`.

---

## 2. Role & Permission Verification Matrix

| Role / Actor | Expected Access | Verified Code Behavior | Status | Defect Reference |
|---|---|---|---|---|
| **Super Admin** | Cross-tenant admin controls when authorized; never leak another tenant's private Todos in exports | Has admin bypass on calendar events; however ICS/CSV export (`collectAuthorizedExportEvents`) dumps ALL employees' `WorkspaceTodo` items across the tenant without privacy check | **FAIL** | `CAL-DEF-002` |
| **Tenant Admin** | Full tenant Calendar management; private events & personal Todos of employees remain hidden unless shared | Same export leak (`CAL-DEF-002`); `WorkspaceShell.tsx` omits `/tenant/calendar` in `isTenantAdminOnlyRoute` | **FAIL** | `CAL-DEF-002`, `CAL-DEF-019` |
| **HR Admin / HR Manager** | Full HR Calendar CRUD + room/booking admin | `hr` and `hr_manager` are included in `hr-rbac.middleware.ts:13` (`HR_ADMIN_ROLES`) yet **omitted** from `calendar-auth.ts` `HR_ADMIN_ROLES`, creating inconsistent admin checks between `/api/calendar/*` and `/api/v1/hr/*`; `hr/calendar` route shares (`recipientIds`) silently dropped on create; `DELETE /v1/hr/todo/items/:id` hardcodes `isHR=true` allowing any `hrm.*` user to delete colleagues' personal Todos | **FAIL** | `CAL-DEF-001`, `CAL-DEF-010` |
| **Manager** | View public/team/shared events; manage own events & authorized team resources | Team visibility events omitted completely from `collectAuthorizedExportEvents`; Share recipient `Employee.id` vs `User.id` bug breaks manager/team sharing & RSVP | **FAIL** | `CAL-DEF-002`, `CAL-DEF-009` |
| **Employee (ESS)** | View own events, shared events, holidays, company/team public events; never access `/hr/*` admin endpoints or other users' private events/Todos | `PATCH /api/v1/{me,hr}/todo/items/status` -> `TodoService.updateTaskStatus` (`todo.service.ts:340-360`) checks ONLY `{ id: sourceId, tenantId }` with **NO `userId`/`employeeId` ownership check** (critical IDOR); `CalendarService.getEvents` (`88-109, 725`) derives `isAdminOrHrAdmin` from `actor.roles` ignoring `isHR: false` on `/me/calendar/events`; `/me/calendar/events` exposes up to 300 employees' DOB/joining dates/emails; Web `/calendar` triggers 403 against `/hr/calendar/events`; Notification `actionUrl` hardcodes `/hr/calendar` | **FAIL** | `CAL-DEF-001`, `CAL-DEF-010`, `CAL-DEF-014`, `CAL-DEF-018` |
| **Explicit `DENY` Override User** | Explicit `DENY` on `hrm.events.*` MUST block access even if user role grants `ALLOW` | `requireCalendarAdmin` (`calendar-auth.ts:496-502`) & `canUserMutateCalendarEvent` (`345-352`) only inspect **index `0`** of resolved permissions for explicit `DENY` (if a DENY rule appears after index `0` or another rule, DENY is bypassed); `collectAuthorizedExportEvents` completely omits `actor.isExplicitlyDenied("hrm.events.view")` | **FAIL** | `CAL-DEF-002`, `CAL-DEF-010` |
| **Unauthenticated Booking Client** | Can fetch public booking types & book/cancel via token only | Works when unauthenticated; Conferencing room route `POST /conferencing/rooms` (`calendar.routes.ts:4196`) has **no admin guard** (any authenticated tenant user can call it) | **PARTIAL / FAIL** | `CAL-DEF-004`, `CAL-DEF-018` |

---

## 3. Cross-Cutting RBAC & Ownership Defects

1. **`CAL-DEF-001` (P0 Critical IDOR):** Any authenticated employee/user in the same tenant can toggle the completion status of another user's `WorkspaceTodo` or `MeetingActionItem` via `PATCH /api/v1/me/todo/items/status` (`todo.service.ts:340-360`). Additionally, `DELETE /api/v1/hr/todo/items/:id` (`hr-collaboration.routes.ts:365-373`) hardcodes `isHR=true`, allowing any user with basic `hrm.*` role membership (`lines 63-67`) to delete colleagues' personal `WorkspaceTodo` items.
2. **`CAL-DEF-002` (P0 Privacy Leak):** `collectAuthorizedExportEvents` (`calendar.routes.ts:3838-3943`) bypasses `actor.isExplicitlyDenied("hrm.events.view")`, leaks all employees' private `WorkspaceTodo` rows to Admin ICS/CSV exports (`lines 3883-3898`), and uses unsafe raw `description.contains(userId)` substring matching (`line 3888`).
3. **`CAL-DEF-010` (P1 Auth/DENY Gap):** Index-`0` permission check in `requireCalendarAdmin` and `canUserMutateCalendarEvent`, missing `hr`/`hr_manager` parity in `calendar-auth.ts`, `isHR: false` bypass in `CalendarService.getEvents`, and silent drop of `recipientIds` in `hr-collaboration.routes.ts:202-236`.
4. **Mobile Route Guard Bypass (`CAL-DEF-019`):** `mobile-app/app/_layout.tsx:98-107` does not enforce navigation-registry role/permission guards on `/sheets/*` routes (`calendar-event-detail`, `calendar-event-form`).
5. **UI Privilege Leakage (`CAL-DEF-014`, `CAL-DEF-015`):**
   - Web `unified-calendar-app.tsx:1515-1521` sets `isUserOwnerOrAdmin` so `admin`/`super_admin` see Edit/Delete buttons on read-only composite items.
   - Mobile `calendar-event-form.tsx:234-245` displays `"Schedule Anyway"` override option to non-privileged users (server returns `403`).
