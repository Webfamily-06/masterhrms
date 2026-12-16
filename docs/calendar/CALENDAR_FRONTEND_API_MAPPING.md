# MasterHRMS Calendar Module — Frontend Architecture & API Integration Mapping

**Audit Date:** 2026-12-16  
**Scope:** Complete frontend state management, React Query caching, validation, and API wiring across `CMS/src/` and `mobile-app/`.

---

## 1. Frontend Architecture Overview

### Web (`CMS`)
- **State & Caching (`@tanstack/react-query` + component `useState`)**:
  - `UnifiedCalendarApp` (`CMS/src/components/calendar/unified-calendar-app.tsx`) has no Zustand store or dedicated React Context; it holds all view/modal/form state locally and fetches server state via `useQuery` and `useMutation`.
  - **API Client (`CMS/src/lib/api.ts:34-53,247-252`)**: `API_BASE` defaults to `"/api"` in browser, automatically stripping a duplicate `"/api/"` prefix (`api.get("/api/calendar/events")` and `api.post("/calendar/events")` both resolve to `/api/calendar/...`).
  - **Dual Query Strategy**:
    1. `["calendar-events", yyyy-MM]` -> `GET /api/calendar/events?startDate=...&endDate=...` (`lines 705-757`, window +/- 1 month around `currentDate`).
    2. `["hr-calendar-composite-events", yyyy-MM]` -> `GET /api/hr/calendar/events` or `/api/me/calendar/events` (`lines 760-799`), filtered client-side to exclude `sourceDomain === "calendar"` and merged/deduplicated with primary events (`lines 801-828`).
  - **Query Key Invalidation Mismatch Bugs**:
    1. `CMS/src/components/chat/unified-chat-app.tsx:5443-5461` (`scheduleMeetingMutation`) invalidates `["calendar", "events"]` instead of `["calendar-events"]`, leaving the Workspace Calendar stale!
    2. `CMS/src/lib/socket.ts:769-829` (Pusher `calendar:*` listeners) invalidates `["calendar-events"]`, but omits `["hr-calendar-composite-events"]`.
  - **Permission Hiding (`isUserOwnerOrAdmin`)**: Client checks `role` strings and `userPermission` (`owner | edit | view`), plus `isEmployeePath = pathname.startsWith("/me")`.

### Mobile (`mobile-app`)
- **Screens & State**: `CalendarAppScreen` (`mobile-app/app/apps/calendar.tsx`), `CalendarEventFormSheet` (`app/sheets/calendar-event-form.tsx`), `CalendarEventDetailSheet` (`app/sheets/calendar-event-detail.tsx`), and `utils/calendar.ts`.
- **Detail Handoff Fragility**: `selectedCalendarEventCache` (`mobile-app/utils/calendar.ts`) passes the clicked event object in memory to `CalendarEventDetailSheet`. There is no `GET /api/calendar/events/:id` refetch fallback if the cache is empty (e.g., cold push-notification deep link).
- **API Base Path (`mobile-app/services/api.ts:112-114`)**: Appends path directly to `getApiBaseUrl()`. Note: `hrmsApi.getCompositeCalendarEvents()` calls `/api/v1/hr/calendar/events` / `/api/v1/me/calendar/events` (`hrms-api.ts:1005-1017`), while Web calls `/hr/calendar/events` (`/api/hr/calendar/events`). **Bug:** `hrmsApi.getMyMeetings()` (`hrms-api.ts:3500`, used by ESS panel) calls `/api/hr/meetings` instead of `/api/v1/me/meetings`!

---

## 2. Complete Frontend-to-Backend API Mapping

### A. Core Workspace Calendar Actions (Web & Mobile)

| UI Action | Frontend File | Hook / Service | HTTP Method | Endpoint | Request Body / Params | Response Structure | Backend Handler | Status |
|---|---|---|---|---|---|---|---|---|
| Load primary events | `unified-calendar-app.tsx:705-757`, `calendar.tsx:106-113` | `useQuery` (`["calendar-events"]`) / `hrmsApi.getCalendarEvents` | `GET` | `/api/calendar/events` | Query: `startDate`, `endDate`, optional `category`, `status`, `search` | `{ success, data: CalendarEventItem[] }` (Web catches error & returns `[]`, hiding errors; `isLoadingPrimary` unused) | `calendarRouter.get("/events")` (`calendar.routes.ts:432`) | **Partial** |
| Load composite HR/ME events | `unified-calendar-app.tsx:760-799`, `calendar.tsx:115-122` | `useQuery` (`["hr-calendar-composite-events"]`) / `hrmsApi.getCompositeCalendarEvents` | `GET` | Web: `/api/hr/calendar/events` or `/api/me/calendar/events`; Mob: `/api/v1/hr/calendar/events` or `/api/v1/me/calendar/events` | Query: `startDate`, `endDate` | Array / `{ data: CalendarEventItem[] }` (Mob retries `/me/` on 401/403) | `hrCollaborationRouter` / `meCollaborationRouter` -> `CalendarService.getEvents` | **Partial** (`CalendarService` ignores shares/public visibility on `/me/`) |
| Fetch categories | `unified-calendar-app.tsx:659`, `calendar-event-form.tsx:160` | `useQuery` (`["calendar-categories"]`) / `hrmsApi.getCalendarCategories` | `GET` | `/api/calendar/categories` | None | `{ success, data: CalendarCategory[] }` | `calendarRouter.get("/categories")` (`L195`) | **Working** |
| Create category | `unified-calendar-app.tsx:899-914` | `useMutation` (`createCategoryMutation`) | `POST` | `/api/calendar/categories` | `{ name, color }` (note: backend checks `label`! Verify req/res parity) | `{ success, data }` | `calendarRouter.post("/categories")` (`L208`) | **Working** (Web) / **Unused in UI** (Mob `hrmsApi.createCalendarCategory`) |
| Fetch meeting rooms | `unified-calendar-app.tsx:673`, `calendar-event-form.tsx:165` | `useQuery` (`["calendar-rooms"]`) / `hrmsApi.getMeetingRooms` | `GET` | `/api/calendar/rooms` | None | `{ success, data: MeetingRoom[] }` | `calendarRouter.get("/rooms")` (`L2802`) | **Working** |
| Search eligible recipients | `organization-member-selector.tsx:57-74`, `calendar-event-form.tsx:170` | `useQuery` (`["eligible-recipients"]`) / `hrmsApi.getEligibleRecipients` | `GET` | `/api/calendar/eligible-recipients` | Web: `?q=...`; Mob: no query | `{ success, data: EligibleRecipient[] }` | `calendarRouter.get("/eligible-recipients")` (`L322`) | **Working** |
| Create calendar event | `unified-calendar-app.tsx:917-942`, `calendar-event-form.tsx:208-248`, `mail-utility-panel.tsx:523`, `unified-chat-app.tsx:5443` | `useMutation` / `hrmsApi.createCalendarEvent` | `POST` | `/api/calendar/events` | `{ title, startDate, endDate, allDay, category, location, meetingLink, roomId, recurrenceRule, description, visibility, timezone, sharedWith, reminders, ignoreConflicts?, sourceModule?, sourceId?, sourceUrl? }` | `201`: `{ success, data }` or `409`: `{ error, code: "SCHEDULING_CONFLICT", conflicts }` | `calendarRouter.post("/events")` (`L1041`) | **Working** (Chat invalidation key bug) |
| Update calendar event | `unified-calendar-app.tsx:945-972`, `calendar-event-form.tsx:209` | `useMutation` / `hrmsApi.updateCalendarEvent` | `PUT` | `/api/calendar/events/:id` | Same payload + `recurrenceScope?: "this_occurrence" \| "all_occurrences"`, `ignoreConflicts?` | `{ success, data }` or `409` conflicts | `calendarRouter.put("/events/:id")` (`L1477`) | **Partial** (Backend `P2025` bug when editing virtual `rec-...` ID with `all_events`) |
| Cancel calendar event | `unified-calendar-app.tsx:992-1007`, `calendar-event-detail.tsx:102` | `useMutation` / `hrmsApi.cancelCalendarEvent` | `POST` | `/api/calendar/events/:id/cancel` | `{ recurrenceScope?: "this_occurrence" \| "all_occurrences" }` | `{ success, data }` | `calendarRouter.post("/events/:id/cancel")` (`L2173`) | **Working** (Web) / **Partial** (Mob hardcodes `this_occurrence`) |
| Delete calendar event | `unified-calendar-app.tsx:975-989`, `calendar-event-detail.tsx:121` | `useMutation` / `hrmsApi.deleteCalendarEvent` | `DELETE` | `/api/calendar/events/:id` | None | `{ success, message }` | `calendarRouter.delete("/events/:id")` (`L2528`) | **Working** (blocks `hr_admin` at route) |
| Submit RSVP response | `unified-calendar-app.tsx:1010-1028`, `calendar-event-detail.tsx:81`, `mail-utility-panel.tsx:558` | `useMutation` / `hrmsApi.rsvpCalendarEvent` | `POST` | `/api/calendar/events/:id/rsvp` | `{ rsvpStatus: "pending" \| "accepted" \| "declined" \| "tentative" }` | `{ success, rsvpStatus, shares }` | `calendarRouter.post("/events/:id/rsvp")` (`L2381`) | **Working** |
| Share event | `unified-calendar-app.tsx:1031-1046` | `useMutation` | `POST` | `/api/calendar/events/:id/share` | `{ recipientId, permission: "view" \| "edit" }` | `{ success, shares }` | `calendarRouter.post("/events/:id/share")` (`L2610`) | **Working** (Web) / **Unused** (Mob `hrmsApi.shareCalendarEvent`) |
| Revoke share | `unified-calendar-app.tsx:1049-1063` | `useMutation` | `DELETE` | `/api/calendar/events/:id/share/:recipientId` | Path params `id`, `recipientId` | `{ success, shares }` | `calendarRouter.delete("/events/:id/share/:recipientId")` (`L2734`) | **Working** (Web) / **Unused** (Mob `hrmsApi.revokeCalendarShare`) |
| Fetch event audit logs | `unified-calendar-app.tsx:1238-1251` | Direct `api.get` | `GET` | `/api/calendar/events/:id/audit-logs` | Path param `id` | `{ success, data: AuditLog[] }` | `calendarRouter.get("/events/:id/audit-logs")` (`L2896`) | **Working** (Web) / **Missing** (Mobile) |
| Export window `.ics` | `unified-calendar-app.tsx:1483-1490` | Native `fetch` + Bearer token | `GET` | `/api/calendar/export/ics` | Query: `startDate`, `endDate` | `text/calendar` `.ics` file (with client RFC-5545 fallback) | `calendarRouter.get("/export/ics")` (`L3036`) | **Working** (Web) / **Missing** (Mobile) |
| Export Google `.csv` | `unified-calendar-app.tsx:1492-1499` | Native `fetch` | `GET` | `/api/calendar/export/google-csv` | Query: `startDate`, `endDate` | `text/csv` (with client CSV fallback) | `calendarRouter.get("/export/google-csv")` (`L3054`) | **Working** (Web) / **Missing** (Mobile) |
| Export single event `.ics` | `unified-calendar-app.tsx:1501-1508` | Native `fetch` | `GET` | `/api/calendar/events/:id/export/ics` | Path param `id` | `text/calendar` `.ics` file | `calendarRouter.get("/events/:id/export/ics")` (`L3069`) | **Working** (Web) / **Missing** (Mobile) |
| Check scheduling conflicts | N/A | **None in UI** (conflicts checked inline on `POST`/`PUT /events`) | `POST` | `/api/calendar/check-conflicts` | `{ startDate, endDate, roomId?, sharedWith? }` | `{ conflict: boolean, conflicts }` | `calendarRouter.post("/check-conflicts")` (`L2843`) | **API_ONLY** |
| Preview recurrence dates | N/A | **None in UI** | `POST` | `/api/calendar/recurrence/preview` | `{ startDate, recurrenceRule }` | `{ occurrences: string[] }` | `calendarRouter.post("/recurrence/preview")` (`L2871`) | **API_ONLY** |
| Google / Outlook Calendar sync | **No UI trigger in Calendar** | **None** | `POST` / `GET` | `/api/calendar/google-sync`, `/api/calendar/google-sync/status` (backend stub only; no Outlook sync endpoint) | None | `{ success: true, message/status }` | `calendarRouter` (`L3127-3133`) | **Missing** (Stub backend, no UI) |

> **Subtle Request Parameter Mismatch Flagged During Audit:**
> Notice in `unified-calendar-app.tsx:902` (`createCategoryMutation`), frontend posts `{ name, color }`, whereas `calendarRouter.post("/categories")` (`calendar.routes.ts:212`) should be checked/aligned on `label` vs `name` field acceptance (verify whether backend reads `req.body.label || req.body.name` before modifying in future). Let's note line check if unverified (`calendar.routes.ts:208` uses `label`).

### B. Booking Pages & 6-Provider Video Conferencing APIs (`hr/meetings/page.tsx:505-708`)
- `GET/POST /api/calendar/bookings/types`, `PUT/DELETE /api/calendar/bookings/types/:id`
- `GET /api/calendar/bookings/appointments`, `POST /api/calendar/bookings/appointments/:id/cancel`
- `GET /api/calendar/public/bookings/:tenantId/:slug/slots?date=...`
- `GET /api/calendar/conferencing/providers`, `PUT /api/calendar/conferencing/providers/:providerId`, `POST /api/calendar/conferencing/rooms`
- All **Working** in Web `/hr/meetings`; **Missing** in Mobile.

### C. Productivity OAuth Configuration APIs (`productivity-oauth-settings.tsx:320-395`)
- `GET /api/integrations/productivity` / `PUT /api/integrations/productivity/:id`
- `POST /api/integrations/productivity/:id/oauth/start` (for `google-calendar`, `outlook-calendar`)
- `POST /api/integrations/productivity/:id/verify`, `POST .../disconnect`
- `GET /api/integrations/productivity/platform`, `PUT /api/integrations/productivity/platform/:vendor`
- All **Working for credential/OAuth setup only** in Web Integration panels; **Missing** any actual calendar event synchronization calls.

### D. Separate Domain Calendar Frontend Calls
- `GET /api/v1/me/leave/team-calendar` -> `me/leave/team-calendar/page.tsx` & `mobile-app`
- `GET/POST /api/paydesk/calendars` -> `hr/payroll/calendar/page.tsx` & `mobile-app/app/hr/payroll/calendar.tsx`
- `GET /api/hr/posh-compliance/overview`, `POST .../calendar/generate-month`, `POST .../calendar/:id/mark-filed` -> `hr/compliance/posh-calendar/page.tsx` & `mobile-app`
