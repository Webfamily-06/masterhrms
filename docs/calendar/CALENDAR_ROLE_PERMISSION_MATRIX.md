# MasterHRMS Calendar Module — Role, Permission & Multi-Tenant Security Matrix

**Audit Date:** 2026-12-16  
**Scope:** Role-based access, permission resolution, custom tenant roles, IDOR checks, and multi-tenant isolation across `server/src/` and `CMS/src/`.

---

## 1. Security & Permission Governance Findings

1. **Direct `rawPrisma` Bypass:** `calendar.routes.ts`, `CalendarService`, `CalendarSyncService`, `CalendarReminderScheduler`, `CalendarAuditService`, `CalendarConflictService`, and `CalendarExportService` all use `db = rawPrisma || prisma`, bypassing Prisma's `tenant-isolation.extension.ts` proxy and relying solely on manual `where: { tenantId }` filters in application code.
2. **Missing `hrm.calendar.*` RBAC Resource:** `server/src/lib/hrm-permissions-catalog.ts` defines `hrm.events.*` (`view_calendar`, `view`, `create`, `edit`, `delete`, `approve`, `manage`) and `hrm.meetings.*`, **but has no `hrm.calendar.*` resource**.
   - `hrCollaborationRouter` passes `allowedPermissions: ["hrm.calendar", "hrm.todo", "hrm.collaboration"]` (`hr-collaboration.routes.ts`), which do not match `hrm.events.*`, so Custom Tenant Roles with `hrm.events.view_calendar` still fail `/api[/v1]/hr/calendar/events`.
   - `calendar.routes.ts` **never** calls `requirePermission`, `UserPermissionOverride`, `WorkspaceRole`, or `buildDataScopeFilter` (`data-scope.ts`) — it uses hardcoded `req.user.roles` array checks.
3. **Frontend Visibility Hiding ≠ Security:** `CMS` checks `isUserOwnerOrAdmin` (`unified-calendar-app.tsx:1515-1523`) in UI buttons, while backend routes under `/api/calendar/*` omit role checks on critical tenant-wide admin endpoints (detailed in §3).

---

## 2. Role Access Matrix (Backend-Verified)

| Role | Calendar Visibility (`GET /api/calendar/events` & `/hr\|me/calendar/events`) | Create Event (`POST`) | Edit Event (`PUT`) | Delete Event (`DELETE`) | Cancel Event (`POST /cancel`) | Private Event (`visibility: "private"`) | Share / Revoke Manage | Team / Org / Meetings |
|---|---|---|---|---|---|---|---|---|
| **Super Admin** (`super_admin`) | All tenant events (including all users' private events & personal `WorkspaceTodo` items) | Yes | Any tenant event | Yes | Any tenant event | **Yes (sees ALL users' private events)** (`L558`) | Yes | Full `/hr/meetings` + `/hr-zoom-meetings` + Platform OAuth |
| **Tenant Admin** (`tenant_admin`) | All tenant events (including private events & personal todos) | Yes | Any tenant event | Yes | Any tenant event | **Yes (sees ALL users' private events)** (`L558`) | **BUG (403)**: Not in `["super_admin", "admin", "hr_admin"]` at `L2629`/`L2734` unless owner! | Full Meetings + Productivity OAuth (`requireTenantAdmin`) |
| **HR Admin** (`hr_admin`) | Org/team events + all tenant personal todos (`L696-764`) | Yes | Any tenant event | **BUG (403)** on `DELETE /api/calendar/events/:id` (`L2552` checks `super_admin`/`tenant_admin` only!), YES on `/api/v1/hr/calendar/events/:id` | Yes | Own or explicitly shared (not bypass unless `super_admin`/`tenant_admin`) | Yes (`POST/DELETE .../share`) | Full `/hr/meetings` & composite `/hr/calendar/events` |
| **HR / HR Manager** (`hr`, `hr_manager` without `hr_admin`) | Treated as standard Employee inside `/api/calendar/events`; gets composite view on `/api/hr/calendar/events` | Yes (own) | Own or `share.permission === "edit"` | Own only | Own only | Own + shared | Own only | Accesses `/hr/meetings` via `hrMeetingsRouter` |
| **Manager** | Same as Employee in `/api/calendar/events`; NO manager-team `CalendarEvent` scoping; sees dept approved leaves (`L861-966`) | Yes (own) | Own or `share.permission === "edit"` | Own only | Own only | Own + shared | Own only | Team meetings if participant or `hrm.meetings.*` |
| **Employee** (`employee`) | Own + shared + `organization` + public category + dept leaves + self `WorkspaceTodo` (`CalendarService /me/calendar/events` bug omits shared & org events!) | Yes (own) | Own or `share.permission === "edit"` | Own only | Own only | Own + shared (`CalendarService` `/me/` bug omits shared) | Own only | Own `/me/meetings`; **Mobile `hrmsApi.getMyMeetings()` calls `/api/hr/meetings` -> 403 bug** |
| **Custom Tenant Role** | Cannot use custom RBAC inside `/api/calendar/*`; ignored by hardcoded role string checks; `hrm.events.*` fails `hrCollaborationRouter` due to `["hrm.calendar"]` mismatch | Yes (base auth) | Own or share `edit` | Own only | Own only | Own + shared | Own only | Only works where `hrm.meetings.*` explicitly checked |

---

## 3. Critical Security, Authorization & IDOR Findings

### Critical / High Findings
1. **Unprotected Tenant Admin Endpoints Accessible to Any Employee (`calendar.routes.ts`):**
   Because `calendarRouter.use(requireAuth, resolveTenantContext)` (`L118`) enforces auth + tenant context without role guards on sub-routes, any authenticated `employee` can invoke:
   - `POST / PUT / DELETE /api/calendar/categories(/:id)` (`L208-320`): Modify/delete tenant-wide calendar categories.
   - `GET / POST / PUT / DELETE /api/calendar/bookings/types(/:id)` (`L3140-3190`): Create/modify/delete organization public booking pages.
   - `GET /api/calendar/bookings/appointments` (`L3193`) & `POST /api/calendar/bookings/appointments/:id/cancel` (`L3213`): View external guest names/emails/notes and force-cancel any host's appointment without `cancelToken`.
   - `GET / PUT /api/calendar/conferencing/providers(/:providerId)` (`L3232-3257`) & `POST /conferencing/rooms` (`L3260`): Read/overwrite tenant-wide Vault-encrypted Zoom/Meet/Teams/Webex conferencing provider credentials!
   - `POST /api/calendar/reminders/process-due` (`L3115`): Trigger tenant-wide reminder sweeps manually.
2. **`hr_admin` HR Over-Exposure to Personal To-Dos (`calendar.routes.ts:696-764`):**
   `GET /api/calendar/events` checks `["super_admin", "tenant_admin", "admin", "hr_admin"]` and exposes **every tenant user's private/personal `WorkspaceTodo` items** onto the admin's calendar view.
3. **`description` Substring Match Risk (`calendar.routes.ts:443, 696-764`):**
   Prisma queries match `{ description: { contains: `"${userId}"` } }` to surface legacy `<!--META:...-->` shares. While `CalendarEvent` validates parsed share objects in JS afterwards, `WorkspaceTodo` relies on substring matching without structural verification.
4. **Role String Drift Across Endpoints (`tenant_admin` vs `hr_admin`):**
   - `DELETE /events/:id` (`L2552`) excludes `hr_admin`.
   - `POST/DELETE /events/:id/share` (`L2629, L2734`) excludes `tenant_admin`.
5. **Super Admin / Tenant Admin Private Event Bypass (`L558`):**
   `isSystemAdmin` allows admins to view `visibility: "private"` calendar events created by employees. This policy should be reviewed for privacy compliance (explicit private event secrecy vs admin audit).

### Verified Multi-Tenant Safeguards (Working)
- `GET /api/calendar/eligible-recipients` strictly scopes `profile: { tenantId }` (`L322`).
- `POST /api/calendar/events` validates every `recipientId` belongs to the caller's `tenantId` before creating `CalendarEventShare` rows.
- `CalendarReminderScheduler` queries with explicit `tenantId` isolation and broadcasts via `PusherService.triggerUserEvent(ev.tenantId, ...)` so reminders cannot leak across tenants.
- Public booking routes (`/public/bookings/:tenantId/...`) strictly scope lookup to `:tenantId` and require timing-safe SHA-256 `cancelTokenHash` verification.
