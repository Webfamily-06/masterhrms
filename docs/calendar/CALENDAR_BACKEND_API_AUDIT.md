# MasterHRMS Calendar Module — Backend API & Business Logic Audit

**Audit Date:** 2026-12-16  
**Scope:** Complete backend routing, middleware, service logic, lifecycle flows, recurrence, timezone, reminders, exports, and error handling inside `server/src/`.

---

## 1. Express Mount & Middleware Architecture (`server/src/index.ts`)

No central route aggregator exists in `server/src/routes/`. Global middleware on `/api` includes `ensurePqcReady`, `backgroundTaskMiddleware`, `securityHeadersMiddleware`, `cors`, `express.json`, `workspaceHostMiddleware`, `maintenanceMiddleware`, `requireActiveSubscription` (`index.ts:749`), and `hrEmailAutoTriggerMiddleware` (`index.ts:808`).

Calendar-relevant router mounts:
- `/api/calendar` -> `calendarRouter` (`server/src/index.ts:989`) — **Note:** No `/api/v1/calendar` mount exists.
- `/api/integrations/productivity` -> `tenantProductivityOAuthRouter` (`index.ts:942`), plus top-level OAuth callbacks:
  - `GET /google-calendar/oauth/callback` -> `handleProductivityOAuthCallback("google-calendar", ...)` (`index.ts:950`)
  - `GET /outlook-calendar/callback` -> `handleProductivityOAuthCallback("outlook-calendar", ...)` (`index.ts:951`)
- `/api/hr-meetings` & `/api/v1/hr-meetings` -> `hrMeetingsRouter` (`index.ts:1005-1006`)
- `/api/external-gateways` & `/api/v1/external-gateways` -> `externalGatewaysRouter` (`index.ts:1045-1046`)
- `/api` & `/api/v1` -> `platformFoundationRouter` (`index.ts:1059-1060`, globally applies `requireAuth, resolveTenantContext` at `platform-foundation.routes.ts:42`), mounting:
  - `/hr/meetings`, `/me/meetings`, `/hr/zoom-meetings` (`lines 87-89`)
  - `/hr` (`hrCollaborationRouter`, `line 97`) -> `/api[/v1]/hr/calendar/events`
  - `/me` (`meCollaborationRouter`, `line 98`) -> `/api[/v1]/me/calendar/events`

Background Worker:
- `CalendarReminderScheduler.start()` (`server/src/index.ts:1298`) runs a `60_000ms` `setInterval` when `!isServerless && NODE_ENV !== "test"`.

---

## 2. Complete Route Inventory

### A. `calendarRouter` (`server/src/routes/calendar.routes.ts`)

1. **Unauthenticated Public Booking Routes (`lines 57-116`, BEFORE `requireAuth` at `line 118`)**:
   - `GET /api/calendar/public/bookings/:tenantId/:slug` (`L57`) — Booking page metadata.
   - `GET /api/calendar/public/bookings/:tenantId/:slug/slots` (`L68`) — Available slots computed against tenant `CalendarEvent` busy windows + existing appointments in `Setting`.
   - `POST /api/calendar/public/bookings/:tenantId/:slug/book` (`L82`) — Creates public booking appointment (`201`) with timing-safe SHA-256 `cancelTokenHash` and synthesized conference link.
   - `POST /api/calendar/public/bookings/:tenantId/cancel/:cancelToken` (`L105`) — Cancels guest booking via token.
2. **Authenticated Core Calendar Routes (`requireAuth, resolveTenantContext` at `line 118`; NO Zod schemas; uses `db = rawPrisma || prisma`)**:
   - `GET /api/calendar/categories` (`L195`) — Reads/auto-seeds 6 default categories in `Setting` (`scope: "TENANT"`, `group: "calendar"`, `key: "categories"`).
   - `POST /api/calendar/categories` (`L208`), `PUT /api/calendar/categories/:id` (`L252`), `DELETE /api/calendar/categories/:id` (`L293`) — **No role/permission guard** (any employee can mutate tenant categories).
   - `GET /api/calendar/eligible-recipients` (`L322`) — Queries up to 50 tenant users (`profile: { tenantId }`).
   - `GET /api/calendar/events` (`L432`) — Lists visible `CalendarEvent` records (personal, team/org, shared, public categories), expands RRULE recurrences when `windowStart`/`windowEnd` supplied, and merges read projections of: (1) non-trash `WorkspaceTodo` (`L694-858`), (2) approved `LeaveRequest` (`L861-966`), (3) active `Holiday` (`L969-1031`). Does NOT project `Meeting`, `ZoomMeeting`, `TrainingSession`, Birthdays, or Anniversaries.
   - `POST /api/calendar/events` (`L1041`) — Past-date validation using `timezoneOffsetMinutes`, conflict checking (`CalendarConflictService.checkConflicts`, `409` unless `ignoreConflicts`), atomic `db.$transaction` with `pg_advisory_xact_lock`, relational shares + reminders, dual-write `<!--META:...-->` into `description`, audit log, notifications, and Pusher `calendar:event-shared`.
   - `PUT /api/calendar/events/:id` (`L1477`) — Supports `this_occurrence` (creates/updates exception row) vs full event/series update. **Critical bug (`L2019-2054`)**: inside the `$transaction` update branch, code writes `where: { id }` / `eventId: id` using raw `req.params.id` instead of resolved `masterId`/`existing.id`, causing Prisma `P2025` (`500`) whenever updating all occurrences from a virtual `rec-{masterId}-{ts}` occurrence ID!
   - `POST /api/calendar/events/:id/cancel` (`L2173`) — Cancels single occurrence or entire series, marks pending reminders `"failed"`, notifies attendees, emits `calendar:event-cancelled`.
   - `POST /api/calendar/events/:id/rsvp` (`L2381`) — Attendee-only RSVP (`accepted | declined | tentative | pending`), updates relational share + `<!--META:...-->`, notifies organizer, emits `calendar:rsvp-updated`.
   - `DELETE /api/calendar/events/:id` (`L2528`) — Owner or `["super_admin", "tenant_admin"]` only (`hr_admin` omitted!), cascades shares/reminders, notifies, emits `calendar:event-deleted`.
   - `POST /api/calendar/events/:id/share` (`L2610`) & `DELETE /api/calendar/events/:id/share/:recipientId` (`L2734`) — Owner or `["super_admin", "admin", "hr_admin"]` (`tenant_admin` omitted!).
   - `GET /api/calendar/rooms` (`L2802`) — Lists active `MeetingRoom`s (auto-seeds 3 defaults on empty tenant).
   - `POST /api/calendar/check-conflicts` (`L2843`) — Calls `CalendarConflictService.checkConflicts`.
   - `POST /api/calendar/recurrence/preview` (`L2871`) — Calls `CalendarRecurrenceService.previewOccurrences`.
   - `GET /api/calendar/events/:id/audit-logs` (`L2896`) — Reads `AuditLog` (`CALENDAR_EVENT`).
   - `GET /api/calendar/export/ics` (`L3036`), `GET /api/calendar/export/google-csv` (`L3054`), `GET /api/calendar/events/:id/export/ics` (`L3069`).
   - `POST /api/calendar/reminders/process-due` (`L3115`) — Triggers `CalendarReminderScheduler.processDueReminders(tenantId)` (**no admin guard**).
   - `POST /api/calendar/google-sync` (`L3127`) & `GET /api/calendar/google-sync/status` (`L3131`) — Gated by `requireEntitlement("google-workspace")`; **literal stubs returning mock JSON**.
   - `GET/POST/PUT/DELETE /api/calendar/bookings/types(/:id)`, `GET /bookings/appointments`, `POST /bookings/appointments/:id/cancel`, `GET/PUT /conferencing/providers(/:providerId)`, `POST /conferencing/rooms` (`L3140-3268`) — Managed via `BookingConferencingService`; **all lack admin/HR role guards**!

### B. Composite Collaboration Calendar Routes
- `hrCollaborationRouter` (`server/src/routes/hr-collaboration.routes.ts`):
  - Guarded by `requireHrOrAdmin({ allowedPermissions: ["hrm.calendar", "hrm.todo", "hrm.collaboration"] })`.
  - `GET /api[/v1]/hr/calendar/events`, `POST /api[/v1]/hr/calendar/events`, `DELETE /api[/v1]/hr/calendar/events/:id`.
- `meCollaborationRouter` (`server/src/routes/me-collaboration.routes.ts`):
  - Authenticated tenant user access (`GET/POST/DELETE /api[/v1]/me/calendar/events`).
- **`CalendarService` (`server/src/services/calendar.service.ts:1-845`)**:
  - `getEvents()` aggregates `10` sources (`CalendarEvent`, `Holiday`, `Meeting`, `TrainingSession`, `LeaveRequest`, Birthdays, Work Anniversaries, `WorkspaceTodo`, `CandidateInterview`, `CandidateOnboarding`).
  - **Defects**: (1) For non-HR callers (`!isHR`), filters `{ tenantId, userId }` only — **omitting shared events (`CalendarEventShare`) and `visibility === "organization"`** (`L628-632`), does not filter out `cancelled` events, and does not expand RRULEs; (2) Maps `Meeting` rows without `meetingUrl` (`L64-93`); (3) `createEvent()` omits `shares`, `reminders`, `recurrenceRule`, `roomId`, and `visibility`.

---

## 3. Lifecycle, Recurrence, Timezone & Reminder Services Audit

### Recurrence (`server/src/services/calendar-recurrence.service.ts`)
- Parses and expands `FREQ=DAILY|WEEKLY|MONTHLY|YEARLY`, `INTERVAL`, `BYDAY`, `BYMONTHDAY`, `COUNT`, and `UNTIL`.
- Supports exception events (`recurringSeriesId` + `originalStartTime`) for single-occurrence reschedules or cancellations.

### Reminders (`server/src/services/calendar-reminder.scheduler.ts`)
- Polls every 60s across tenants using `rawPrisma` with explicit `ev.tenantId` scoping; expands upcoming recurring events 14 days ahead (`L248-256`).
- **Verified Bugs**:
  1. **Double-counted telemetry (`L382` & `L429`)**: Increments `dispatchedCount++` both inside in-app dispatch and again after the relational reminder block.
  2. **`"both"` channel partial-failure swallowed (`L358-360`)**: Sets `isDispatched = inAppSuccess || emailSuccess`, marking the reminder `"sent"` even when email delivery failed!
  3. **Legacy `<!--META:...-->` fallback loop (`L488-522`)**: Dispatches `in_app` only and skips email delivery completely even for `"email"`/`"both"` reminders.
  4. **In-memory lock only (`isRunning`)**: No distributed lock across clustered workers/replicas, risking duplicate reminder dispatches if multi-instance polling runs simultaneously (mitigated only in Vercel serverless where `!isServerless` prevents background loop startup).

### Transactionality & Cross-Service Consistency
- Primary `POST /api/calendar/events` and `PUT /api/calendar/events/:id` use `db.$transaction(...)` with PostgreSQL `pg_advisory_xact_lock` keyed on `tenantId + roomId` for double-booking prevention.
- Dual-write of `<!--META:...-->` alongside `CalendarEventShare` and `CalendarEventReminder` introduces legacy sync complexity.
- **`.ics` Import Missing**: Only `.ics` **export** exists (`CalendarExportService`). Mail parses `.ics` attachments at read time (`detectCalendarInviteInEmail`), but no `POST /api/calendar/import/ics` endpoint exists.
