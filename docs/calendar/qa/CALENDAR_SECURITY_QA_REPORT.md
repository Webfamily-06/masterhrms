# MasterHRMS Unified Calendar — Security QA Report

**Audit Scope:** Authorization, IDOR, Privilege Escalation, Export Data Leakage, Injection Risks, Input Validation, Public Route Exposure

---

## 1. Security Defects Summary

| Defect ID | Severity | Vulnerability Class | Location | Verification Status |
|---|---|---|---|---|
| `CAL-DEF-001` | **P0 Critical** | Broken Object Level Authorization (IDOR) & Unauthorized Delete | `server/src/services/todo.service.ts:340-360`; `server/src/routes/hr-collaboration.routes.ts:365-373` | Confirmed by code inspection |
| `CAL-DEF-002` | **P0 Critical** | Sensitive Data Exposure (All Private Todos Leaked in Export) & DENY Bypass | `server/src/routes/calendar.routes.ts:3838-3943` | Confirmed by code inspection |
| `CAL-DEF-003` | **P0 Critical** | CRLF iCalendar Injection & CSV Formula Injection | `server/src/services/calendar-export.service.ts:200,212,217,300-308` | Confirmed by code inspection |
| `CAL-DEF-004` | **P1 High** | Missing Admin Authorization Guard on Provisioning Endpoint | `server/src/routes/calendar.routes.ts:4196` (`POST /conferencing/rooms`) | Confirmed by code inspection |
| `CAL-DEF-010` | **P1 High** | Explicit `DENY` Override Bypass (Index-0 check) & Role Flag Bypass (`isHR: false`) | `server/src/lib/calendar-auth.ts:345-352,496-502`; `CalendarService.getEvents:88-109,725` | Confirmed by code inspection |
| `CAL-DEF-018` | **P2 Medium** | Unwanted Employee PII Exposure on `/me/calendar/events` (300 employees DOB/join/email) | `CalendarService.getEvents` / `me-collaboration.routes.ts` | Confirmed by code inspection |
| `CAL-DEF-019` | **P2 Medium** | Client Route Guard Bypass (`/sheets/*` in Mobile) | `mobile-app/app/_layout.tsx:98-107` | Confirmed by code inspection |

---

## 2. Detailed Vulnerability Analysis

### `CAL-DEF-001` — Cross-User Todo Status IDOR & Broad HR Delete
- **Endpoint:** `PATCH /api/v1/me/todo/items/status`, `PATCH /api/v1/hr/todo/items/status` -> `TodoService.updateTaskStatus`
- **Code Defect:** `todo.service.ts:340-360` queries `workspaceTodo` and `meetingActionItem` using only `{ id: sourceId, tenantId }`. No `userId` or `employeeId` ownership condition is applied, enabling horizontal privilege escalation across any tenant employee's personal Todos or meeting action items.
- **Secondary Defect:** `DELETE /api/v1/hr/todo/items/:id` (`hr-collaboration.routes.ts:365-373`) passes `isHR: true` for any actor satisfying broad `hrm.*` permission/role matching (`lines 63-67`), allowing unauthorized deletion of colleagues' personal `WorkspaceTodo` items.

### `CAL-DEF-002` — Export All-Todo Privacy Leak & Missing `DENY` Check
- **Endpoint:** `GET /api/calendar/export/ics`, `GET /api/calendar/export/google-csv` -> `collectAuthorizedExportEvents` (`calendar.routes.ts:3838-3943`)
- **Code Defects:**
  1. When caller is Admin/HR Admin (`lines 3883-3898`), export dumps ALL tenant `WorkspaceTodo` records without privacy filtering, exposing private employee personal Todos.
  2. Fails to invoke `actor.isExplicitlyDenied("hrm.events.view")` (violating Stage/P0 `DENY` precedence).
  3. Uses substring match `description.contains(userId)` (`line 3888`) instead of structured relation/share checks.
  4. Omits `team` visibility events, legacy `[SharedWith:]` shares, and prior recurring masters intersecting the date window.

### `CAL-DEF-003` — Export Injection Risks (`CAL-DEF-003`)
- **ICS Injection (`calendar-export.service.ts:200, 212, 217`):** `URL:`, `RRULE:`, and `ORGANIZER:MAILTO:` interpolate values without stripping `\r` / `\n`, allowing malicious input to break out into forged `VALARM` or iCalendar properties.
- **CSV Formula Injection (`lines 300-308`):** `generateGoogleCsv` does not neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.

### `CAL-DEF-010` — Explicit `DENY` Index-0 Defect & `isHR: false` Leak
- `requireCalendarAdmin` (`calendar-auth.ts:496-502`) and `canUserMutateCalendarEvent` (`lines 345-352`) only inspect array index `0` for explicit `DENY`, meaning subsequent `DENY` entries in multi-rule resolution are silently ignored.
- `CalendarService.getEvents` (`lines 88-109, 725`) checks `actor.roles` for admin privileges even when invoked via `meCollaborationRouter` with `isHR: false`.
