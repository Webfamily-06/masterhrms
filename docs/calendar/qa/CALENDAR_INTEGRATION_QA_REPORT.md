# MasterHRMS Unified Calendar — Cross-Module Integration QA Report

**Audit Scope:** Chat (`unified-chat-app.tsx`), Mail (`mail-utility-panel.tsx`), Projects / CRM / Helpdesk (`CalendarService`, `mergeCalendarEvents`), Meetings (`hr/meetings`, `me/meetings`, `HrMeetingsPanel`), Todos (`TodoService`, `hr-collaboration`, `me-collaboration`), External Sync (`google-calendar`, `outlook-calendar`, `ios-calendar`, ICS)

---

## 1. Ecosystem Integration Findings

| Integration Point | Observed Implementation | QA Status | Defect ID |
|---|---|---|---|
| **Todos <-> Calendar (`hr` & `me` Collaboration)** | `TodoService.updateTaskStatus` (`todo.service.ts:340-360`) checks `{ id: sourceId, tenantId }` with NO user/employee ownership check; `DELETE /v1/hr/todo/items/:id` (`hr-collaboration.routes.ts:365-373`) allows any `hrm.*` role to delete peers' personal Todos; Admins receive all personal Todos in ICS/CSV export | **CRITICAL FAIL** | `CAL-DEF-001`, `CAL-DEF-002` |
| **Chat -> Calendar Invalidation** | `CMS/src/components/chat/unified-chat-app.tsx:5456` invalidates `["calendar", "events"]` rather than the actual Calendar query keys | **FAIL** | `CAL-DEF-014` |
| **Mail -> Calendar Quick Event** | `CMS/src/components/mail/mail-utility-panel.tsx:1097` passes invalid visibility values (`"shared"` / `"public"`) | **FAIL** | `CAL-DEF-019` |
| **Projects / CRM / Helpdesk -> Mobile Calendar** | `mobile-app/utils/calendar.ts:213-235` (`mergeCalendarEvents`) duplicates integrated items (`id` vs `event-${id}`); `calendar.tsx:55` hardcodes 11 chips omitting `projects`, `crm`, `helpdesk` | **FAIL** | `CAL-DEF-016`, `CAL-DEF-017` |
| **HR Meetings Mobile (`HrMeetingsPanel`)** | `components/hr/enterprise-addon-panels.tsx:380,64` has syntax error `TS1382` breaking `tsc`; lines `31-37` fail 100% of creates with `400` (`"Organizer is required."`) | **FAIL** | `CAL-DEF-015` |
| **Meetings & Bookings <-> Conflict Checker** | `CalendarConflictService` (`lines 54-92, 131-175`) ignores `MeetingAttendee` conflicts; `bookAppointment` ignores `Meeting` and `CalendarEvent` conflicts | **FAIL** | `CAL-DEF-006`, `CAL-DEF-007` |
| **Global Navigation (`WorkspaceShell.tsx`)** | Omits `/hr/calendar` from ⌘K search, omits `/tenant/calendar` from `isTenantAdminOnlyRoute`, retains dead `/apps/calendar` reference | **PARTIAL FAIL** | `CAL-DEF-019` |
| **External Sync (`google-calendar`, `outlook-calendar`, `ios-calendar`)** | `/api/calendar/google-sync` & `/status` (`4051,4055`) are stubs; Outlook/iOS sync and ICS import do not exist | **STUB / MISSING** | `CAL-DEF-005` |
