# MasterHRMS Calendar P1 — Stage B API Contract Specification

**Date:** 2026-12-16  
**Scope:** Canonical Stage B backend contracts for `calendar.routes.ts`, `hr-collaboration.routes.ts`, and `me-collaboration.routes.ts`. Existing response envelopes (`{ success: true, data }` and collaboration array/object shapes) are preserved without breaking existing Web or Mobile consumers.

---

## 1. Unified Calendar Feed (`GET /api/calendar/events`)

### Authentication & Authorization
- Middleware: `requireAuth`, `resolveTenantContext`, `requireCoreModule("calendar")`.
- Enforces `actor.isExplicitlyDenied("hrm.events.view")` (`403 RBAC_EXPLICIT_DENY`) and record-level visibility via `canUserAccessCalendarEvent`.

### Query Parameters
| Parameter | Type | Validation / Behavior |
|---|---|---|
| `startDate` | Optional ISO-8601 string | Validated by `validateCalendarDateWindow`; invalid date returns `400 INVALID_DATE`. |
| `endDate` | Optional ISO-8601 string | Validated; `endDate < startDate` returns `400 INVALID_DATE_RANGE`; `(endDate - startDate) > 730 days` returns `400 DATE_RANGE_TOO_LARGE`. |
| `category` | Optional string | Filters Calendar events, Tasks/Todos, Leave projections, and Holidays (`"all"` returns all permitted categories). |
| `visibility` | Optional string | Optional filter across `CalendarEvent.visibility`. |
| `status` | Optional string | Defaults to excluding `"cancelled"` unless explicitly requested (`status=all` or `status=cancelled`). |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "rec-master_1-1797670800000",
      "masterEventId": "master_1",
      "tenantId": "tenant-1",
      "title": "Weekly Sync",
      "description": "Sanitized plain description without <!--META:...-->",
      "startDate": "2026-12-14T09:00:00.000Z",
      "endDate": "2026-12-14T09:30:00.000Z",
      "allDay": false,
      "category": "Meetings",
      "visibility": "organization",
      "status": "confirmed",
      "timezone": "America/New_York",
      "tenantTimezone": "America/New_York",
      "organizerName": "Alice HR",
      "organizerEmail": "alice@company.com",
      "organizerAvatarUrl": "https://...",
      "isShared": false,
      "userPermission": "owner",
      "userRsvp": "accepted",
      "shares": [
        {
          "id": "sh_1",
          "eventId": "master_1",
          "recipientId": "user_2",
          "recipientName": "Bob Engineer",
          "recipientEmail": "bob@company.com",
          "recipientAvatarUrl": "https://...",
          "permission": "edit",
          "rsvpStatus": "tentative"
        }
      ],
      "reminders": [],
      "sourceDomain": "calendar"
    }
  ]
}
```

### Additive Fields & Deduplication Guarantees
- **Share enrichment:** Missing/terminated tenant users safely resolve `recipientName: "Former Member"` (or `"Team Member"` when email-only without profile `fullName`), never raw UUIDs.
- **Leave deduplication:** Canonical `LeaveRequest` projections take precedence over `CalendarEvent` rows with `sourceModule: "hrms_leave"` matching the same `sourceId`, avoiding duplicate rows for the same leave while keeping distinct employees separate.
- **Holiday filtering:** Respects `?category=`, `branchIds` (`holidayAppliesToBranch`), and tenant-timezone day boundaries.

---

## 2. Single-Event Lookup API (`GET /api/calendar/events/:id`)

### Supported `:id` Formats
1. Standard non-recurring or synced `CalendarEvent.id` (e.g. `evt_123`).
2. Recurring series master `CalendarEvent.id` (returns master record + `recurrenceRule`).
3. Virtual recurring occurrence ID `rec-{masterId}-{epochMs}` parsed via `parseOccurrenceReference`.
   - Validates `masterEvent.recurrenceRule` and series membership via `isOccurrenceInSeries`.
   - Checks for an existing persisted exception (`recurringSeriesId = masterId AND originalStartTime = derivedOccurrenceDate`); if present and permitted, returns the exception overlay (`masterEventId` preserved). Otherwise synthesizes the occurrence using Stage A `CalendarRecurrenceService` wall-clock duration and inherits enriched metadata.

### Responses
| Status | Code | Condition |
|---|---|---|
| `200 OK` | — | Authorized owner, shared attendee, team-visible manager (where permitted), or org-visible tenant user. Returns `{ success: true, data }`. |
| `400 Bad Request` | `INVALID_OCCURRENCE_ID` | Malformed `rec-...` timestamp or syntax. |
| `400 Bad Request` | `INVALID_EVENT_ID` | Non-matching ID format (`!/^[a-zA-Z0-9._:-]{3,128}$/`). |
| `400 Bad Request` | `INVALID_OCCURRENCE_REFERENCE` | Virtual timestamp does not belong to `masterEvent`'s RRULE series. |
| `403 Forbidden` | `RBAC_EXPLICIT_DENY` | User has explicit `DENY` override on `hrm.events.view`. |
| `403 Forbidden` | `CALENDAR_ACCESS_DENIED` | Intra-tenant user lacks access (e.g., private event of another user, even if caller is HR/Tenant Admin). |
| `404 Not Found` | `EVENT_NOT_FOUND` | Nonexistent ID or cross-tenant event (prevents cross-tenant existence leakage). |

---

## 3. Collaboration Feeds & Mutations (`/api[/v1]/hr/calendar/events` & `/me/calendar/events`)

### `GET /api[/v1]/hr/calendar/events`
- Access guard: Requires at least one `HR_CALENDAR_VIEW_PERMISSIONS` (`hrm.events.view_calendar`, `hrm.events.view`, `hrm.events.manage`, `hrm.calendar.view`, `hrm.calendar.manage`, `hrm.admin.*`, or Admin/HR role). Mere `hrm.todo.view` holders receive **`403 CALENDAR_VIEW_FORBIDDEN`** and never receive `isHR: true`.
- `startDate` / `endDate`: Validated by `validateCalendarDateWindow` (`400 INVALID_DATE` / `INVALID_DATE_RANGE` / `DATE_RANGE_TOO_LARGE`).

### `POST /api[/v1]/hr/calendar/events` & `POST /api[/v1]/me/calendar/events`
- Validates non-empty `title`, valid ISO `startDate`/`endDate` (`endDate >= startDate`), valid IANA `timezone` (`400 INVALID_TIMEZONE`), and tenant membership of `recipientIds` (`400 CROSS_TENANT_SHARING_FORBIDDEN`).
- `/me/calendar/events` forces `visibility` to `"private" | "team"` (blocks escalation to `"organization"` for non-privileged employees).
- Delegates persistence via `CalendarService.createEvent` and writes `CalendarAuditService.record`.

### `DELETE /api[/v1]/hr/calendar/events/:id` & `DELETE /api[/v1]/me/calendar/events/:id`
- Supports virtual `rec-{masterId}-{ts}` references cleanly via `parseVirtualRefForCollab`.
- Authorizes via `CalendarService.deleteEvent` -> `canUserMutateCalendarEvent`:
  - Returns `404` for missing or cross-tenant events.
  - Returns `403` when an HR Manager or other user attempts to delete another user's private event.
  - Records audit trail via `CalendarAuditService.record`.
