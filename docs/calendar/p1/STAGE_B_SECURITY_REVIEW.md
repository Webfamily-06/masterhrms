# MasterHRMS Calendar P1 — Stage B Security & Authorization Review

**Date:** 2026-12-16  
**Scope:** End-to-end security review of Stage B routes, helpers, sync engine, and P0 boundary preservation.

---

## 1. Authoritative Boundary (`server/src/lib/calendar-auth.ts`)

- All Stage B endpoints (`GET /api/calendar/events`, `GET /api/calendar/events/:id`, `/hr/calendar/events`, `/me/calendar/events`) resolve caller context through `resolveCalendarActor(req)` (never trusting client-supplied role flags, headers, or query params like `userId` / `isHR`).
- **Explicit `DENY` Precedence Preserved:**
  - `GET /api/calendar/events` and `GET /api/calendar/events/:id` check `actor.isExplicitlyDenied("hrm.events.view")` (`403 RBAC_EXPLICIT_DENY`) before returning any event data.
  - Custom role permissions and non-expired `UserPermissionOverride` rows remain respected cleanly.

---

## 2. Vulnerability Remediations Verified in Stage B

| Risk / Vector | Pre-Stage B Behavior | Stage B Remediation & Verification |
|---|---|---|
| **Overbroad `isHR` Escalation in `hr-collaboration.routes.ts`** | Anyone holding `hrm.todo.view` could call `GET /hr/calendar/events` and be passed `isHR: true` into `CalendarService.getEvents`. | Restricted `GET /hr/calendar/events` to `HR_CALENDAR_VIEW_PERMISSIONS` (`403 CALENDAR_VIEW_FORBIDDEN` for `hrm.todo.view`-only users). Computed `effectiveIsHR` strictly from `isAdminOrHrAdmin || hrm.events.manage_all || hrm.events.view_calendar || hrm.calendar.manage`. Verified in `calendar-p1-stage-b-security.test.ts`. |
| **Private Event Deletion via `/hr` & `/me` Collab Routes** | `DELETE /hr/calendar/events/:id` & `/me/calendar/events/:id` called `CalendarService.deleteEvent`, which ran permissive `deleteMany` allowing non-owners/HR to delete private events without `403`. | Hardened `CalendarService.deleteEvent` with `canUserMutateCalendarEvent` (returning `404` when absent/cross-tenant, `403` when unauthorized, protecting private events even from `hr_admin` / `tenant_admin`). Added `parseVirtualRefForCollab` + audit logging. |
| **Raw Employee `organization` Visibility Escalation on `/me`** | `POST /me/calendar/events` accepted arbitrary `visibility` and `recipientIds` without validating tenant ownership or permission. | Clamped `/me` visibility to `"private" | "team"`, enforced `validateTenantUserIds(prisma, tenantId, recipientIds)` (`400 CROSS_TENANT_SHARING_FORBIDDEN`), validated ISO dates & IANA timezone (`400 INVALID_TIMEZONE`). |
| **Single-Event Cross-Tenant Existence Enumeration (`GET /api/calendar/events/:id`)** | Endpoint did not exist; direct lookups risk returning `403` vs `404` across tenants. | Queries `{ id, tenantId }` strictly scoped to caller's `tenantId`. Cross-tenant IDs and nonexistent IDs both return identical `404 { error: "Event not found", code: "EVENT_NOT_FOUND" }`. Intra-tenant private events return `403 CALENDAR_ACCESS_DENIED` without leaking title/description. |
| **Raw PII / Recipient UUID Exposure & N+1 Leakage** | Shares returned raw `recipientId` UUIDs; risk of unscoped user lookup. | `batchLoadTenantRecipientProfiles` queries `prisma.user.findMany` with `where: { id: { in: uniqueIds }, profile: { tenantId } }` plus defensive `u.profile?.tenantId === tenantId` check. Unknown/former users fall back safely to `"Former Member"`. |
| **Cross-Tenant Sync Organizer Injection** | `CalendarSyncService.resolveOrganizerUserId` accepted fallback user IDs when employee/profile lookup failed, and accepted writes without verifying `expectedSourceTenantId`. | Enforced `expectedSourceTenantId === tenantId` (`CROSS_TENANT_SYNC_FORBIDDEN`), verified candidate organizer belongs to `tenantId` via `profile.tenantId` / `employee.tenantId` / `tenant.memberships`, and skipped unknown cross-tenant shares inside `$transaction`. |
| **Query & Expansion DoS** | Missing date-range caps on `/hr` and `/me` collaboration `GET`; unbounded master query risk. | Shared `validateCalendarDateWindow` rejects ranges `> 730` days (`400 DATE_RANGE_TOO_LARGE`); prior-month recurring master lookup bounded (`take: 250`, in-memory series bound via `CalendarRecurrenceService` caps). |
| **Internal Metadata Leakage (`<!--META:...-->`)** | Raw DB `description` can hold `<!--META:...-->` sync/reminder JSON. | Both `GET /api/calendar/events` (masters & virtual occurrences) and `GET /api/calendar/events/:id` strip internal metadata cleanly via `parseCalendarMetadata`. |

---

## 3. Data Governance & Billing Confirmation

- **Zero Billing / Plan Bypass Introduced:** Built-in Calendar features remain available on all tenant plans; `google-calendar`, `outlook-calendar`, and `ios-calendar` remain isolated as the 3 external add-ons.
- **Zero Schema / Live DB Changes:** No changes to `server/prisma/schema.prisma`, no migrations, and no production DB access occurred.
