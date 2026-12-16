# MasterHRMS Calendar — Pre-Stage D P0 Security Report (`CAL-DEF-001`, `CAL-DEF-002`, `CAL-DEF-010` P0 RBAC)

**Date:** 2026-12-16  
**Status:** FIXED LOCALLY & VERIFIED BY UNIT/INTEGRATION TESTS

---

## 1. Todo Horizontal IDOR & HR Delete Bypass (`CAL-DEF-001`)

### Root Cause Confirmed
- `TodoService.updateTaskStatus` (`server/src/services/todo.service.ts`) filtered `workspaceTodo` and `meetingActionItem` updates strictly by `{ id: sourceId, tenantId }` without checking ownership or assignee/creator identity.
- `server/src/routes/hr-collaboration.routes.ts` hardcoded `isHR = true` on `DELETE /api/v1/hr/todo/items/:id` and accepted broad `hrm.*` wildcard checks on personal Todo actions.

### Implemented Remediation
- Introduced explicit `TodoAuthorizationError` (`403` / `404` status mapping) in `server/src/services/todo.service.ts`.
- Enforced strict caller ownership (`actor.userId === record.userId`, no `isHR` or `hrm.*` wildcard bypass) for personal `workspaceTodo` updates and `deletePersonalTodo`.
- Enforced assignee/creator/organizer or explicit meeting-management authorization on `meeting_action` status updates, evaluating explicit `DENY` overrides across the full actor permission list.
- Updated `server/src/routes/hr-collaboration.routes.ts` and `server/src/routes/me-collaboration.routes.ts` to pass full actor context to `TodoService` and propagate `TodoAuthorizationError.statusCode` (`403` / `404`) rather than swallowing into `500` or bypassing ownership.
- Scoped `getTodoItems` personal `workspaceTodo` queries strictly to `userId`.

### Verification
- `server/src/tests/calendar-pre-d-security.test.ts` (5 test cases) verifies:
  - Cross-user `workspaceTodo` status mutation returns `403`.
  - Cross-user HR Todo delete without ownership returns `403` (no `isHR=true` bypass).
  - Personal owner update/delete succeeds cleanly.
  - Explicit `DENY` on `hrm.todo.view` / `hrm.events.view` blocks authorized export/todo mutations.

---

## 2. Export Confidentiality Leak & Explicit `DENY` Enforcement (`CAL-DEF-002`)

### Root Cause Confirmed
- `collectAuthorizedExportEvents` (`server/src/routes/calendar.routes.ts`) returned all tenant users' personal `WorkspaceTodo` items to Admin callers, relied on unsafe `description.contains(userId)` matching, omitted `meta.isTrash` / `isArchived` / `cancelled` exclusions, and skipped `team` visibility, `[SharedWith:]` shares, prior recurring masters, and `actor.isExplicitlyDenied("hrm.events.view")`.

### Implemented Remediation
- Rebuilt `collectAuthorizedExportEvents` in `server/src/routes/calendar.routes.ts` with:
  1. Explicit `DENY` enforcement on `hrm.events.view` and `hrm.todo.view`.
  2. Strict per-user `WorkspaceTodo` isolation (`userId === callerUserId`, no admin cross-user Todo leak, no `description.contains(userId)`).
  3. Filtering out `isTrash`, `isArchived`, and `cancelled` Todo items.
  4. Canonical visibility, `team` membership, relational share + `[SharedWith:]`, and prior recurring master boundary evaluation.
- Added explicit `DENY` enforcement on `GET /api/calendar/events/:id/export/ics`.

### Verification
- `server/src/tests/calendar-pre-d-export-security.test.ts` (4 test cases) verifies admin Todo isolation, explicit `DENY` blocking, trashed/archived Todo exclusion, and shared/team event inclusion.

---

## 3. RBAC Hardening (`CAL-DEF-010`)

- Updated `server/src/lib/calendar-auth.ts` so `canUserMutateCalendarEvent` and `requireCalendarAdmin` inspect **all** entries in permission arrays for explicit `DENY` rather than stopping at index `[0]`.
- Reconciled `HR_ADMIN_ROLES` (`hr_admin`, `hr_manager`, `hr`) consistently across calendar auth guards.
- Enforced strict `allowElevatedFeedScope = Boolean(isHR)` in `CalendarService.getEvents` so `/me/calendar/events` never elevates scope for HR/Admin role holders.
