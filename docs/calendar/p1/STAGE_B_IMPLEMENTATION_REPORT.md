# MasterHRMS Calendar P1 — Stage B Implementation Report

**Date:** 2026-12-16  
**Stage:** P1 Stage B — Unified Calendar Feeds, Single-Event API, HR/ME Collaboration Hardening & Cross-Module Synchronization  
**Status:** COMPLETED & VERIFIED LOCALLY (Awaiting Explicit Stage C Approval)  
**Production Policy:** Local implementation & verification only. Zero Prisma schema changes, zero migrations/`db push`, zero `git commit`/`git push`, zero Vercel deployments.

---

## 1. Executive Summary

Stage B completed all four technical workstreams while preserving all Stage A (`13/13`) and P0 (`17/17`) guarantees:

1. **Timezone Fallback Reconciliation & Ambiguous DST Documentation:**
   - Reconciled `DEFAULT_CALENDAR_TIMEZONE` in [calendar-timezone.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/calendar-timezone.ts) from `"Asia/Kolkata"` to `"UTC"` so `resolveEffectiveTimezone` resolves strictly `explicit -> tenantTimezone -> "UTC"` (never overriding `"UTC"` or explicit user/tenant timezones with `"Asia/Kolkata"`).
   - Documented RFC 5545 / IANA `compatible` (first-occurrence) handling for ambiguous fall-back wall-clock hours (`America/New_York 2026-11-01 01:30` -> `2026-11-01T05:30:00.000Z`) in [STAGE_B_TIMEZONE_DECISION.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/calendar/p1/STAGE_B_TIMEZONE_DECISION.md).
2. **Unified Calendar Feeds (`B1`):**
   - Created shared helper module [calendar-feed-helpers.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/calendar-feed-helpers.ts) providing `validateCalendarDateWindow`, `resolveTenantTimezone`, `batchLoadTenantRecipientProfiles`, `attachRecipientProfilesToShares`, `holidayAppliesToBranch`, and `emitCalendarRealtime`.
   - Upgraded `GET /api/calendar/events` in [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts):
     - Enforces shared ISO date validation and 730-day range cap via `validateCalendarDateWindow`.
     - Resolves `tenantTimezone`, actor `Employee` record (`{ id, departmentId, managerId, branchId }`), and in-window events in parallel (`Promise.all`), reusing the single employee lookup across Todos, Leaves, and Holidays.
     - Loads bounded prior-month recurring masters (`take: 250`, filtered for `recurrenceRule && !recurringSeriesId`) so active recurring series started before `windowStart` expand accurately into the requested window while excluding stale non-recurring records.
     - Enriches event shares and recurring exceptions via a single batched tenant-scoped query (`batchLoadTenantRecipientProfiles`, zero N+1), propagating `masterEventId`, `organizerName`, `organizerEmail`, `organizerAvatarUrl`, enriched `shares` (`recipientName`, `recipientEmail`, `recipientAvatarUrl`), `userPermission`, `userRsvp`, and sanitized descriptions onto virtual `rec-*` occurrences.
     - Deduplicates `hrms_leave` synced `CalendarEvent` projections against canonical `LeaveRequest` projections without collapsing distinct employees.
     - Filters active tenant Holidays by `category`, `branchIds` (`holidayAppliesToBranch`), and tenant-timezone date boundaries (`formatDateKeyInTimeZone` / `formatDateKeyUtc`), sorting the unified feed chronologically.
   - Upgraded [calendar.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/calendar.service.ts):
     - Fixed `getEvents` category filtering (`nonCalendarOnlyDomains`, supporting `projects`, `crm`, `helpdesk`, and custom categories without hiding synced module events).
     - Deduplicated `hrms_leave` vs `LeaveRequest` projections, applied `holidayAppliesToBranch`, fixed UTC year-boundary loops for Birthdays/Anniversaries, and hardened `createEvent`/`deleteEvent` with validated timezone, visibility checks, and `canUserMutateCalendarEvent` (protecting private events from arbitrary deletion).
3. **Secure Single-Event Lookup API (`B2`):**
   - Added `GET /api/calendar/events/:id` in [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts) supporting standard events, recurring masters, virtual `rec-{masterId}-{ts}` occurrences (merging materialized exception overrides when present), and synced events.
   - Enforces `resolveCalendarActor`, `hrm.events.view` explicit `DENY` precedence (`403 RBAC_EXPLICIT_DENY`), `canUserAccessCalendarEvent` (`403 CALENDAR_ACCESS_DENIED`), cross-tenant/nonexistent `404 EVENT_NOT_FOUND` (zero enumeration), format/series checks (`400 INVALID_OCCURRENCE_ID` / `INVALID_EVENT_ID` / `INVALID_OCCURRENCE_REFERENCE`), sanitized descriptions, and enriched organizer/share metadata.
4. **HR & Employee Collaboration Route Hardening (`B3`):**
   - Hardened [hr-collaboration.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-collaboration.routes.ts) and [me-collaboration.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/me-collaboration.routes.ts):
     - Restricted `GET /hr/calendar/events` with `HR_CALENDAR_VIEW_PERMISSIONS` (blocking `hrm.todo.view`-only escalation with `403 CALENDAR_VIEW_FORBIDDEN`) and derived `effectiveIsHR` strictly from HR/Admin calendar permissions (`isAdminOrHrAdmin || manage_all || view_calendar || calendar.manage`).
     - Added `validateCalendarDateWindow` on `/hr` and `/me` `GET` feeds.
     - Validated `POST` titles, ISO dates, IANA timezones, and tenant membership of `recipientIds` (`400 CROSS_TENANT_SHARING_FORBIDDEN`), blocked `/me` escalation to `organization` visibility, and enforced `canUserMutateCalendarEvent` + virtual occurrence ref handling (`parseVirtualRefForCollab`) + `CalendarAuditService.record` on POST/DELETE.
5. **CalendarSyncService Reliability & Cross-Module Hooks (`B4`):**
   - Hardened [calendar-sync.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/ecosystem/calendar-sync.service.ts) with `expectedSourceTenantId` (`CROSS_TENANT_SYNC_FORBIDDEN`), transactional stale share pruning (`tx.calendarEventShare.deleteMany({ where: { eventId, recipientId: { notIn: verifiedParticipantIds } } })`), `resolveTenantTimezone`, `deleteLinkedCalendarEventsBatch`, and Socket.IO (`broadcastToTenant`, `broadcastToUser`) + `PusherService.triggerUserEvent(tenantId, uid, ...)` notifications (`calendar:synced` / `calendar:deleted`).
   - Wired missing create/update/reopen/archive/delete sync hooks in `crm.routes.ts`, `projects.routes.ts`, `projects-workspace.routes.ts`, `projects-expansion.routes.ts`, `helpdesk.routes.ts`, `leave.service.ts`, and `employee-self-service.routes.ts` (executing post-commit outside `$transaction`).

---

## 2. Verification Snapshot

- **`npx tsc --noEmit` (`server/`):** Exit `0` (0 errors).
- **`npx tsc` (`server/` `dist` build + `password-worker.cjs` copy):** Exit `0` (`SERVER_DIST_OK`).
- **Targeted Stage B + Stage A + P0 Suite:** `6 passed (6)` files, **`38 passed (38)`** tests, `0 failed`, `0 skipped`.
- **Full Server Sequential Vitest Suite:** `13 passed (13)` files, **`84 passed (84)`** tests, `0 failed`, `0 skipped`.

Stage B is complete and ready for user review prior to Stage C (`CalendarReminderScheduler` & delivery reliability).
