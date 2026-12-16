# MasterHRMS Calendar P1 — Stage B File Change Matrix

**Date:** 2026-12-16  
**Scope:** Stage B Server & Documentation Changes ONLY (Zero Prisma schema, CMS Stage D, or Mobile Stage E changes).

---

## 1. Stage B Backend Source Files (Created / Modified)

| Status | File Path | Stage B Changes Summary | Compiled `dist` Updated |
|---|---|---|---|
| **New** | [calendar-feed-helpers.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/calendar-feed-helpers.ts) | Added `CalendarFeedValidationError`, `validateCalendarDateWindow`, `resolveTenantTimezone`, `batchLoadTenantRecipientProfiles`, `attachRecipientProfilesToShares`, `holidayAppliesToBranch`, and `emitCalendarRealtime`. | Yes (`dist/lib/calendar-feed-helpers.js`) |
| **Modified** | [calendar-timezone.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/calendar-timezone.ts) | Reconciled `DEFAULT_CALENDAR_TIMEZONE` from `"Asia/Kolkata"` to `"UTC"` so `resolveEffectiveTimezone` resolves `explicit -> tenantTimezone -> "UTC"`. | Yes (`dist/lib/calendar-timezone.js`) |
| **Modified** | [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts) | Upgraded `GET /api/calendar/events` (bounded prior masters, batched share enrichment, leave deduplication, branch/category holiday filters, single employee query) and added `GET /api/calendar/events/:id` (`B2`). | Yes (`dist/routes/calendar.routes.js`) |
| **Modified** | [calendar.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/calendar.service.ts) | Fixed `getEvents` synced-module category filtering (`nonCalendarOnlyDomains`), `hrms_leave` deduplication, branch holiday check, UTC birthday/anniversary loops, validated `createEvent`, and RBAC/private-protected `deleteEvent`. | Yes (`dist/services/calendar.service.js`) |
| **Modified** | [hr-collaboration.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-collaboration.routes.ts) | Narrowed `HR_CALENDAR_VIEW_PERMISSIONS` (blocking `hrm.todo.view` escalation), derived strict `effectiveIsHR`, added `validateCalendarDateWindow`, `recipientIds` validation, virtual occurrence ref handling, and audit logging. | Yes (`dist/routes/hr-collaboration.routes.js`) |
| **Modified** | [me-collaboration.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/me-collaboration.routes.ts) | Added `validateCalendarDateWindow`, input & timezone validation, `recipientIds` cross-tenant check, clamped visibility (`private`/`team`), `canUserMutateCalendarEvent` deletion guard, and audit logging. | Yes (`dist/routes/me-collaboration.routes.js`) |
| **Modified** | [calendar-sync.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/ecosystem/calendar-sync.service.ts) | Added `expectedSourceTenantId`, transactional stale-share pruning, `resolveTenantTimezone`, `deleteLinkedCalendarEventsBatch`, and Socket.IO + Pusher realtime emission. | Yes (`dist/services/ecosystem/calendar-sync.service.js`) |
| **Modified** | [crm.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/crm.routes.ts) | Wired lead conversion, deal edit/stage Won/Lost/reopen, deal delete, and project conversion calendar sync hooks. | Yes (`dist/routes/crm.routes.js`) |
| **Modified** | [projects.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects.routes.ts) | Wired template creation, project edit/archive/delete, task CRUD, and milestone update calendar sync hooks. | Yes (`dist/routes/projects.routes.js`) |
| **Modified** | [projects-workspace.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects-workspace.routes.ts) | Wired `PATCH /:id/meta` and `DELETE /:id/permanent` cascade cleanup (`deleteLinkedCalendarEventsBatch`). | Yes (`dist/routes/projects-workspace.routes.js`) |
| **Modified** | [projects-expansion.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects-expansion.routes.ts) | Wired template instantiation, sprint start/complete, and bulk task update/delete calendar sync hooks. | Yes (`dist/routes/projects-expansion.routes.js`) |
| **Modified** | [helpdesk.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/helpdesk.routes.ts) | Wired `PUT /tickets/:id`, status reopen re-upsert (`slaHours`), and `DELETE /tickets/:id` sync hooks. | Yes (`dist/routes/helpdesk.routes.js`) |
| **Modified** | [leave.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/leave.service.ts) | Extracted `LeaveService.syncApprovedLeaveToCalendar` helper for consistent single & bulk post-commit leave calendar sync. | Yes (`dist/services/leave.service.js`) |
| **Modified** | [employee-self-service.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/employee-self-service.routes.ts) | Wired post-commit `LeaveService.syncApprovedLeaveToCalendar` calls inside `POST /me/team/approvals/bulk-action`. | Yes (`dist/routes/employee-self-service.routes.js`) |

---

## 2. Stage B Test Suites Created

1. [calendar-p1-stage-b-feeds.test.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/tests/calendar-p1-stage-b-feeds.test.ts)
2. [calendar-p1-stage-b-api.test.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/tests/calendar-p1-stage-b-api.test.ts)
3. [calendar-p1-stage-b-security.test.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/tests/calendar-p1-stage-b-security.test.ts)
4. [calendar-p1-stage-b-sync.test.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/tests/calendar-p1-stage-b-sync.test.ts)

---

## 3. Stage B Documentation Deliverables (`docs/calendar/p1/`)

1. `STAGE_B_PRE_IMPLEMENTATION_AUDIT.md`
2. `STAGE_B_TIMEZONE_DECISION.md`
3. `STAGE_B_IMPLEMENTATION_REPORT.md`
4. `STAGE_B_API_CONTRACT.md`
5. `STAGE_B_TEST_RESULTS.md`
6. `STAGE_B_SECURITY_REVIEW.md`
7. `STAGE_B_SYNC_RELIABILITY_REPORT.md`
8. `STAGE_B_FILE_CHANGE_MATRIX.md`
9. `STAGE_B_RISK_AND_REGRESSION_REPORT.md`
10. `STAGE_B_DEFERRED_ISSUES.md`

**Untouched / Preserved Boundaries:**
- `server/prisma/schema.prisma`: **0 lines modified**.
- `CMS/` & `mobile-app/`: **0 lines modified during Stage B** (pre-existing Mail/Marketplace & P0 mobile changes preserved intact).
