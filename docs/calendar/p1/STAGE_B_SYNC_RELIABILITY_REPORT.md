# MasterHRMS Calendar P1 — Stage B Sync Reliability Report

**Date:** 2026-12-16  
**Scope:** Transactional integrity, stale-share cleanup, realtime fan-out, and cross-module hook coverage across `CalendarSyncService` and connected HRMS/CRM/Projects/Helpdesk modules.

---

## 1. Core `CalendarSyncService` Enhancements

File: [calendar-sync.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/ecosystem/calendar-sync.service.ts)

| Reliability Mechanism | Implementation Details |
|---|---|
| **Cross-Tenant Guard (`expectedSourceTenantId`)** | Rejects sync requests immediately with `CROSS_TENANT_SYNC_FORBIDDEN` if caller's `expectedSourceTenantId !== params.tenantId`. Organizer lookup validates `profile.tenantId === tenantId` / `employee.tenantId === tenantId` / tenant membership without trusting unverified IDs. |
| **Transactional Upsert + Stale Share Pruning** | Wraps `CalendarEvent` upsert, `CalendarEventShare` synchronization, and `CalendarEventReminder` writes inside `db.$transaction`: newly added participants get `CalendarEventShare` rows with `rsvpStatus: "pending"`, existing valid participants preserve their existing `rsvpStatus`, and removed participants are pruned via `tx.calendarEventShare.deleteMany({ where: { eventId, recipientId: { notIn: verifiedParticipantIds } } })`. On child write failure, the entire `$transaction` rolls back cleanly and rethrows (no silent partial persistence). |
| **Tenant Timezone Resolution** | Uses `resolveTenantTimezone(db, tenantId)` when explicit event timezone is absent, replacing hardcoded timezone assumptions. |
| **Batched Project / Cascade Cleanup (`deleteLinkedCalendarEventsBatch`)** | Deletes multiple `{ sourceModule, sourceId }` tuples scoped strictly to `tenantId` in a single atomic sweep (`deleteMany({ where: { tenantId, OR: [...] } })`), then emits realtime `calendar:deleted`. |
| **Dual Realtime Fan-out (`emitCalendarRealtime`)** | Emits `calendar:synced` and `calendar:deleted` safely via `broadcastToTenant(tenantId, ...)` + `broadcastToUser(uid, ...)` (3 args) and `PusherService.triggerUserEvent(tenantId, uid, ...)` (4 args). Realtime errors are logged and never roll back committed DB writes. |

---

## 2. Connected Module Hook Coverage Verified

| Source Module | File | Wired Operations |
|---|---|---|
| **CRM Deals & Lead Conversion** | [crm.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/crm.routes.ts) | Lead conversion upsert, `PUT /deals/:id` (upserts open or deletes Won/Lost), `PATCH /deals/:id/stage` (deletes on Won/Lost, re-upserts on reopen), `DELETE /deals/:id`, and `POST /deals/:id/convert-to-project` (`project_deadline` + deal event cleanup). |
| **Projects Core (`projects.routes.ts`)** | [projects.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects.routes.ts) | `POST /from-template`, `PUT /:id`, `DELETE /:id` (batched cleanup), `PATCH /:id/archive`, `POST /tasks`, `POST /:id/tasks`, `PUT /tasks/:taskId`, `DELETE /tasks/:taskId`, and `PATCH /:id/milestones/:mid`. |
| **Projects Workspace (`projects-workspace.routes.ts`)** | [projects-workspace.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects-workspace.routes.ts) | `PATCH /:id/meta` (`isDeleted` / `isArchived` / `cancelled` / title & description changes) and `DELETE /:id/permanent` (cascades `deleteLinkedCalendarEventsBatch` across `project_deadline`, `project_task`, `project_milestone`, and `project_sprint`). |
| **Projects Expansion (`projects-expansion.routes.ts`)** | [projects-expansion.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects-expansion.routes.ts) | `POST /templates/:templateId/instantiate` (milestones + tasks), `POST /:id/sprints/:sid/start` & `/:sid/complete` (`project_sprint` window sync), and `POST /:id/tasks/bulk` (batched `delete` cleanup + bulk `dueDate` upsert/delete). |
| **Helpdesk SLA Tickets** | [helpdesk.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/helpdesk.routes.ts) | `PUT /tickets/:id` (updates synced SLA event title/date), `PUT /tickets/:id/status` reopen re-upsert (`createdAt + slaHours`), and `DELETE /tickets/:id` deletion. |
| **HRMS Leaves (Single + Bulk)** | [leave.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/leave.service.ts), [employee-self-service.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/employee-self-service.routes.ts) | Extracted `LeaveService.syncApprovedLeaveToCalendar` and wired post-`$transaction` commit sync inside `POST /me/team/approvals/bulk-action` for every approved leave request (zero uncommitted phantom events). |

---

## 3. Sync Reliability Verification

All transactional rollback, stale-share pruning, duplicate prevention, cross-tenant rejection, realtime emission, and module-hook behaviors passed in [calendar-p1-stage-b-sync.test.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/tests/calendar-p1-stage-b-sync.test.ts) (`3/3` passing) alongside non-regressed P0 sync tests (`17/17`).
