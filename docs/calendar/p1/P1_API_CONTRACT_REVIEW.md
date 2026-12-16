# MasterHRMS Calendar Module — P1 API Contract Review

**Date:** 2026-12-16  
**Scope:** Canonical Calendar API & Backward-Compatible Feed Contract (`/api/calendar/*`, `/api[/v1]/hr/calendar/*`, `/api[/v1]/me/calendar/*`, `/api/v1/me/meetings`, `/api/calendar/bookings/*`, `/api/calendar/conferencing/*`)

---

## 1. Current Endpoint Inventory & Contract Inconsistencies

### 1.1 Split Primary vs Composite Feeds
| Aspect | `GET /api/calendar/events` (`calendar.routes.ts:552`) | `GET /api[/v1]/hr/calendar/events` (`hr-collaboration.routes.ts:68`) | `GET /api[/v1]/me/calendar/events` (`me-collaboration.routes.ts:30`) |
|---|---|---|---|
| **Response Wrapper** | `{ success: true, data: Event[] }` (**unsorted across 4 merge blocks**) | `NormalizedCalendarEvent[]` (**sorted** by `startDate` asc) | `NormalizedCalendarEvent[]` (**sorted** by `startDate` asc) |
| **Date Validation** | Strict `isNaN`, `start <= end`, `<= 730` days (`400`); **none if omitted** | **None** (`new Date(...)` unguarded, defaults Jan 1–Dec 31 OS-local) | **None** (`new Date(...)` unguarded, defaults Jan 1–Dec 31 OS-local) |
| **Event Sources** | `CalendarEvent` (ad-hoc + synced), `WorkspaceTodo`, `LeaveRequest`, `Holiday` | All `CalendarService` domains (`Meeting`, `TrainingSession`, `Holiday`, `LeaveRequest`, Birthdays, Anniversaries, `JobCandidateInterview`, `CandidateOnboarding`, `CalendarEvent`, `WorkspaceTodo`) | Same engine with `isHR: false` (`own leaves`, `own todos`, `org/shared events` added in P0) |
| **Recurrence Expansion** | Yes (buggy master filter + exception duplication) | **No** (master row once only; exceptions standalone) | **No** |
| **`CalendarEvent` Category Filter** | Applies `category` to `CalendarEvent` & `WorkspaceTodo`, **ignores on `Holiday`** | **Drops all `CalendarEvent` unless `category` is empty/`"all"`/`"event"`** | Same bug (`calendar.service.ts:666`) |
| **Holiday Normalization** | `title: h.name`, `sourceDomain: "holiday"`, `linkTo: "/hr/organization/holidays"` (ignores `branchIds`) | `title: "Holiday: " + h.name`, `sourceDomain: "organization"`, `linkTo: isHR ? ... : ...` (checks `branchIds`) | Same as HR |
| **Leave Deduplication** | Queries **both** `LeaveRequest` AND `CalendarEvent` (`sourceModule: "hrms_leave"`) -> **duplicate entries** | Queries **both** `LeaveRequest` AND `CalendarEvent` (`hrms_leave`) -> **duplicate entries** | Queries **both** -> **duplicate entries** |
| **Leave Team Scope** | Admin = all tenant; Employee = **same-department leaves** + own | HR = all tenant leaves (`reason` exposed) | Employee = **own leaves only** |
| **Attendee `shares` Shape** | Raw DB fields `{ id, eventId, recipientId, permission, rsvpStatus, sharedBy, respondedAt }` — **no display names/avatars** | Omitted (`shares: undefined`) | Omitted (`shares: undefined`) |

### 1.2 Mutation Route Parity & Validation Bypass
- `POST /api/calendar/events` & `PUT /api/calendar/events/:id` (`calendar.routes.ts:1180, 1630`) enforce past-date check, time ordering, conflict advisory locking (`pg_advisory_xact_lock`), category check, cross-tenant `recipientId`/`roomId` checks, `CalendarSyncService`/notification/audit recording, and explicit `DENY` checks.
- **Defect:** `POST/DELETE /api[/v1]/hr/calendar/events` and `POST/DELETE /api[/v1]/me/calendar/events` (`hr-collaboration.routes.ts:96-132`, `me-collaboration.routes.ts:60-96`) call `CalendarService.createEvent` / `deleteEvent` directly, **skipping** past-date checks, conflict checks, cross-tenant checks, audit logging, and private-event ownership protection on `hrCollaborationRouter.delete`!

### 1.3 Missing Single-Event Endpoint (`GET /api/calendar/events/:id`)
- Currently `calendar.routes.ts` defines `PUT /api/calendar/events/:id`, `DELETE /api/calendar/events/:id`, `POST /api/calendar/events/:id/cancel`, `POST .../rsvp`, `POST/DELETE .../share`, `GET .../audit-logs`, and `GET .../export/ics` — **but no `GET /api/calendar/events/:id` endpoint exists!**
- Impact: Deep links (`?eventId=...` from push notifications, emails, or external URLs) cannot fetch a single event on cold start on Web or Mobile.

---

## 2. Canonical Calendar Feed Contract (P1 Design — Backward Compatible)

### 2.1 Preserve Existing Endpoints & Response Envelopes
Do **NOT** remove `/api/calendar/events`, `/api[/v1]/hr/calendar/events`, or `/api[/v1]/me/calendar/events`, and do **NOT** break top-level response envelopes (`{ success: true, data: [...] }` on `/api/calendar/events` vs JSON array `[...]` on `/api[/v1]/{hr,me}/calendar/events`) for existing Web/Mobile consumers.

Instead:
1. **Unify Underlying Normalization Helper (`calendar-feed-helpers.ts`)** so all three feeds share identical:
   - Strict `startDate`/`endDate` ISO validation & `<= 730` day window check (`400 INVALID_DATE` / `INVALID_DATE_RANGE` / `DATE_RANGE_TOO_LARGE`).
   - Authoritative **Leave Deduplication**: when projecting `LeaveRequest`, suppress overlapping `CalendarEvent` rows with `sourceModule: "hrms_leave"` (keeping `LeaveRequest` as canonical leave feed with role-aware `reason` redaction and consistent `timezone`/`allDay` bounds, or unifying into a single canonical leave record ID `leave-${leaveId}`).
   - Authoritative **Holiday Projection**: respect both `category` filter AND `branchIds` scoping (`branchIds` includes employee's `branchId` or is empty), with role-aware `linkTo` (`"/hr/organization/holidays"` vs `"/me/organization/holidays"`).
   - Authoritative **Sync Domain Querying** in `CalendarService.getEvents`: allow `CalendarEvent` for **all** categories (`projects`, `crm`, `helpdesk`, `custom`, etc.), never only `event`/`all`.
   - Standardized optional filter query parameter `?includeDomains=calendar,leave,holiday,todo,meeting,training,birthday,anniversary,interview,onboarding` so callers migrating to a single fetch (`/api/calendar/events?includeDomains=all`) can avoid parallel double requests while legacy callers remain 100% compatible!

### 2.2 Canonical Event Payload Fields (Additive Normalization)
Every event returned by `/api/calendar/events` and `GET /api/calendar/events/:id` will conform cleanly to:

```ts
export interface CanonicalCalendarEventDTO {
  id: string; // DB UUID or `rec-{masterId}-{ts}` for virtual instances, or projected prefix (`leave-...`, `holiday-...`, `todo-...`)
  masterEventId: string | null; // Underlying CalendarEvent.id even when id is `rec-...`
  title: string;
  description: string; // Guaranteed stripped of internal <!--META:...--> block
  startDate: string; // UTC ISO-8601 timestamp
  endDate: string; // UTC ISO-8601 timestamp
  allDay: boolean;
  timezone: string; // Resolved event IANA timezone (fallback: Tenant.timezone -> "UTC")
  tenantTimezone: string; // Active tenant IANA timezone for client display/defaults
  category: string;
  status: "confirmed" | "tentative" | "cancelled" | "completed" | string;
  visibility: "private" | "team" | "organization" | string;
  location: string;
  meetingLink: string | null;
  roomId: string | null;
  room: { id: string; name: string; location?: string | null; capacity?: number } | null;
  recurrenceRule: string | null;
  recurringSeriesId: string | null;
  originalStartTime: string | null;
  isRecurringInstance: boolean;
  sourceDomain: "calendar" | "leave" | "holiday" | "todo" | "meeting" | "training" | "birthday" | "anniversary" | "interview" | "onboarding" | "projects" | "crm" | "helpdesk" | string;
  sourceModule: string | null;
  sourceId: string | null;
  linkTo?: string | null; // Role-aware internal navigation path
  userId: string;
  tenantId: string;
  organizerName: string;
  organizerEmail?: string | null;
  organizerAvatarUrl?: string | null;
  isShared: boolean;
  userPermission: "owner" | "edit" | "view";
  userRsvp: "pending" | "accepted" | "tentative" | "declined";
  shares: Array<{
    id?: string;
    recipientId: string;
    recipientName: string; // Never raw UUID for active users
    recipientEmail: string | null;
    recipientAvatarUrl: string | null;
    permission: "view" | "edit";
    rsvpStatus: "pending" | "accepted" | "tentative" | "declined";
    respondedAt?: string | null;
  }>;
  reminders: Array<{
    id: string;
    minutesBefore: number;
    channel: "in_app" | "email" | "both";
    status: string;
    customScheduledAt: string | null;
    customLabel?: string | null;
  }>;
  cancelledAt: string | null;
  cancelledById: string | null;
}
```

### 2.3 New & Updated Endpoints (Backward Compatible)
1. **ADD `GET /api/calendar/events/:id`**
   - Supports both real `CalendarEvent.id` and `rec-{masterId}-{ts}` virtual IDs via `parseOccurrenceReference`.
   - Enforces `resolveCalendarActor(req)` + `canUserAccessCalendarEvent(actor, event, teamUserIds)` (`404` if cross-tenant or not found, `403` if explicit `DENY` or unauthorized `private`/`team` event).
   - Returns `{ success: true, data: CanonicalCalendarEventDTO }` with enriched `shares` and `reminders`.
2. **FIX `GET /api/calendar/events`**
   - Fixes recurring master fetch (`recurrenceRule: { not: null }`), eliminates exception duplication, spreads enriched `formatted` metadata onto expanded instances, strips `<!--META:...-->` inside `CalendarRecurrenceService.expandSeries`, sorts merged array deterministically by `startDate` asc, and enriches `shares` via a single batched `prisma.user.findMany({ where: { id: { in: recipientIds } }, select: { id, email, profile: { select: { fullName, avatarUrl, tenantId } } } })` (zero N+1 queries!).
   - Fixes `?q=` recipient search support on `GET /api/calendar/eligible-recipients?q=...&limit=...` cleanly (Mobile previously omitted `?q=`, capping >50 user orgs).
3. **HARDEN `POST/DELETE /api[/v1]/hr/calendar/events` & `/me/calendar/events`**
   - Preserve endpoints for backward compatibility, but enforce `resolveCalendarActor`, `canUserMutateCalendarEvent`, validation rules, audit trail recording, and real notification emission — never allowing `hrCollaborationRouter.delete` to bypass private-event ownership.
   - Fix `hrCollaborationRouter` middleware: set `isHR` true **only** when `actor.isAdminOrHrAdmin` or `hrm.events.view` / `hrm.calendar.view` / `hrm.events.manage_all` (not mere `hrm.todo.view`).
4. **FIX `POST /api/calendar/reminders/process-due`**
   - Allow internal cron authentication via timing-safe `x-internal-cron-secret` (or `Authorization: Bearer <CRON_SECRET>`) before `requireAuth` so production Vercel Cron / automation can invoke it without a user JWT, while interactive calls still go through `requireAuth` + `resolveTenantContext` + `requireCalendarAdmin`.
   - Execute both `processDueReminders` and `processDueTodoReminders`.

---

## 3. N+1 Query & Performance Remediation Plan

| Endpoint / Method | Current Query Count Pattern | Target Batched Pattern |
|---|---|---|
| `GET /api/calendar/events` share enrichment | Added enrichment would be N queries if done per share | 1 `user.findMany({ where: { id: { in: allRecipientIds } } })` per response |
| `POST /events` & `PUT /events/:id` recipient tenant checks | `2 * N` sequential `findFirst` queries (`user` + `employee` per share) | 2 batched queries (`user.findMany` + `employee.findMany` using `id: { in }`) + batched notifications |
| `CalendarService.getEvents` (`hr/me`) | 10+ sequential queries; duplicate `employee.findMany` for birthdays + anniversaries | Parallel `Promise.all` grouped across independent domain reads; single `employee.findMany` for active employee birthdays & anniversaries |
| `CalendarReminderScheduler.processDueTodoReminders` | 7–10 queries inside nested `for (todo)` × `for (recipient)` loops every 60s | Batched `user.findMany` & pre-fetched `notification.findMany` across candidate `todoId`s |

---

## 4. Backward-Compatible Migration Strategy (Phased Rollout)

- **Phase 1A (P1):** Keep **both** `/api/calendar/events` and `/api[/v1]/{hr,me}/calendar/events` active and returning their existing top-level JSON formats (`{ success, data }` vs `[...]`), while deduplicating overlapping Leaves/Exceptions internally and fixing visibility/validation holes.
- **Phase 1B (P1 Optional Opt-In):** Add `?includeDomains=...` to `/api/calendar/events` so upgraded Web/Mobile clients can inspect a unified response metadata flag without forcing immediate removal of the composite endpoints.
- **Phase 2+ (Future Deprecation Window):** Only deprecate redundant `/hr|me/calendar/events` polling inside `UnifiedCalendarApp` / `CalendarAppScreen` after verifying 100% source parity (Meetings, Trainings, Birthdays, Anniversaries, Interviews, Onboarding) inside the canonical endpoint and keeping external `/api/v1/{hr,me}/calendar/events` REST routes intact for third-party/API consumers.
