# MasterHRMS Calendar Module — Database & Data Model Forensic Audit

**Audit Date:** 2026-12-16  
**Source Inspected:** `server/prisma/schema.prisma`, `server/prisma/migrations/`, `server/prisma/backups/baseline_pre_step3_2_106_tables.sql`, and `server/scripts/migrate-calendar-metadata.cjs`.

---

## 1. Schema vs Migration History Finding

- Direct inspection across `server/prisma/migrations/**/*.sql` and `server/prisma/backups/baseline_pre_step3_2_106_tables.sql` confirms that **`calendar_events`, `calendar_event_shares`, `calendar_event_reminders`, `meetings`, `meeting_rooms`, `meeting_types`, `meeting_attendees`, `meeting_minutes`, `meeting_action_items`, and `zoom_meetings` do NOT appear in Prisma SQL migrations** — they were applied via `prisma db push` in prior phases.
- Only `statutory_calendar_tasks` (`20261129040000_wave2_complete_a7_to_a11/migration.sql:119`) and `user_email_entity_links` (`20261216110000_complete_webmail_features_and_links`) have explicit migration SQL files.

---

## 2. Primary Calendar Models (`server/prisma/schema.prisma:5877-5962`)

### A. `CalendarEvent` (`@@map("calendar_events")`, `lines 5877-5920`)
- **Primary Key:** `id String @id @default(uuid()) @db.VarChar(36)`
- **Tenant & Ownership FKs:**
  - `tenantId String @map("tenant_id") @db.VarChar(36)` -> `Tenant` (`onDelete: Cascade`)
  - `userId String @map("user_id") @db.VarChar(36)` -> `User` (`onDelete: Cascade`) — **non-nullable**
  - `roomId String? @map("room_id") @db.VarChar(36)` -> `MeetingRoom?`
  - `recurringSeriesId String? @map("recurring_series_id") @db.VarChar(36)` — optional link to master `CalendarEvent` ID (**Note:** `schema.prisma:5898` stores it as a `VarChar(36)` scalar field — **no self-referential Prisma `@relation` exists**, only `@@index([recurringSeriesId])`!)
- **Core Fields:**
  - `title` (`VarChar(255)`), `description` (`String?` — also stores dual-written `<!--META:...-->` JSON), `startDate` (`DateTime`), `endDate` (`DateTime`), `allDay` (`Boolean @default(false)`), `category` (`VarChar(50) @default("general")`), `location` (`VarChar(255)?`), `meetingLink` (`VarChar(500)?`), `timezone` (`VarChar(100) @default("Asia/Kolkata")`).
  - **Cross-Module Origin:** `sourceModule` (`VarChar(40)?`), `sourceId` (`VarChar(64)?`), `sourceUrl` (`VarChar(300)?`).
  - **Status & Soft Cancellation (NO `deletedAt`/`isDeleted` column):** `status` (`VarChar(30) @default("confirmed")`), `cancelledAt` (`DateTime?`), `cancelledById` (`VarChar(36)?`). Deletions are **hard deletes**.
  - **Visibility:** `visibility` (`VarChar(30) @default("team")`).
  - **Recurrence Fields:** `recurrenceRule` (`VarChar(255)?`), `recurrenceEndType` (`VarChar(20)?`), `recurrenceCount` (`Int?`), `recurrenceUntil` (`DateTime?`), `originalStartTime` (`DateTime?`).
  - **Timestamps:** `createdAt`, `updatedAt`.
- **Relations:** `tenant`, `user`, `room`, `shares CalendarEventShare[]`, `reminders CalendarEventReminder[]`.
- **Indexes:** `[tenantId]`, `[userId]`, `[startDate, endDate]`, `[status]`, `[recurringSeriesId]`, `[tenantId, roomId]`, `[tenantId, sourceModule, sourceId]`.
- **Important Index Gap:** `[tenantId, sourceModule, sourceId]` is a non-unique `@@index` (NOT `@@unique`), permitting duplicate cross-module sync rows under race conditions.

### B. `CalendarEventShare` (`@@map("calendar_event_shares")`, `lines 5922-5938`)
- **Primary Key:** `id String @id @default(uuid()) @db.VarChar(36)`
- **FK / Relations:** `eventId` -> `CalendarEvent` (`onDelete: Cascade`). No Prisma relation on `recipientId` or `sharedBy` -> `User`.
- **Fields:** `eventId`, `recipientId`, `permission` (`@default("view")`), `rsvpStatus` (`@default("pending")`), **`sharedBy` (`VarChar(36)` non-nullable with NO default)**, `respondedAt` (`DateTime?`), `createdAt`, `updatedAt`.
- **Tenant Ownership:** **NO `tenantId` column on `CalendarEventShare`** — relies entirely on parent `CalendarEvent.tenantId`.
- **Constraints & Indexes:** `@@unique([eventId, recipientId])`, `@@index([recipientId])`, `@@index([eventId])`.
- **Known Bug:** `CalendarSyncService` (`calendar-sync.service.ts:131-141`) omits `sharedBy`, failing `PrismaClientValidationError` silently!

### C. `CalendarEventReminder` (`@@map("calendar_event_reminders")`, `lines 5940-5962`)
- **Primary Key:** `id String @id @default(uuid()) @db.VarChar(36)`
- **FK / Relations:** `eventId` -> `CalendarEvent` (`onDelete: Cascade`).
- **Fields:** `minutesBefore` (`Int @default(15)`), `channel` (`@default("both")`), `status` (`@default("pending")`), `retryCount` (`@default(0)`), `maxRetries` (`@default(3)`), `nextRetryAt` (`DateTime?`), `lastError` (`VarChar(500)?`), `channelStatus` (`Json?`), `dispatchedAt` (`DateTime?`), `customScheduledAt` (`DateTime?`), `customLabel` (`VarChar(100)?`), `createdAt`, `updatedAt`.
- **Tenant / User Ownership:** **NO `tenantId`, NO `userId`, and NO `remindAt` column on `CalendarEventReminder`**.
- **Known Bug:** `CalendarSyncService` (`calendar-sync.service.ts:105-117`) attempts to create reminders with `{ tenantId, userId, remindAt }`, failing silently!
- **Indexes:** `[eventId]`, `[status, customScheduledAt]`, `[status, nextRetryAt]`.

---

## 3. Distinct Meeting & Video Conferencing Models (NOT `CalendarEvent`)

MasterHRMS maintains **two separate Meeting entities** outside `CalendarEvent` (`schema.prisma:7217-7349, 8437-8460`):

| Model (`@@map`) | Purpose | Relationship to `CalendarEvent` |
|---|---|---|
| `MeetingRoom` (`meeting_rooms`, `L7217`) | Physical/virtual rooms (`tenantId`, unique `[tenantId, name]`, `capacity`, `isActive`) | **Shared FK** — referenced by both `Meeting.roomId` and `CalendarEvent.roomId`. |
| `MeetingTypeMaster` (`meeting_types`, `L7239`) | Meeting types (`name`, `color`, `defaultDuration`, unique `[tenantId, name]`) | Related only to `Meeting`. |
| `Meeting` (`meetings`, `L7257`) | Structured HR/Team meetings (`organizerId -> Employee`, `startTime`, `endTime`, `recurrence`, `meetingUrl`, `agenda`, `status`, no soft-delete) | **Separate entity**, never auto-mirrored to `CalendarEvent`; only projected in `CalendarService.getEvents` (omitted from `/api/calendar/events`). |
| `MeetingAttendee` (`meeting_attendees`, `L7289`) | Attendee links (`meetingId`, `employeeId`, `rsvpStatus`, `attendanceStatus`, `declineReason`, `@@unique([meetingId, employeeId])`) | Independent from `CalendarEventShare`. |
| `MeetingMinute` (`meeting_minutes`, `L7307`) | Minutes recorded per `Meeting` (`tenantId`, `meetingId`, `topic`, `type`, `content`) | Meeting-only. |
| `MeetingActionItem` (`meeting_action_items`, `L7326`) | Action items per `Meeting` (`tenantId`, `meetingId?`, `assigneeId -> Employee`, `dueDate`, `status`, `progress`) | Can sync to `WorkspaceTodo` via `MeetingService`. |
| `ZoomMeeting` (`zoom_meetings`, `L8437`) | Zoom hub sessions (`tenantId`, `topic`, `startDate`, `startTime`, `durationMinutes`, `passcode`, `attendeeIds` JSON, `zoomMeetingId`, `joinUrl`, `startUrl`) | Completely isolated from `CalendarEvent` and `Meeting`. |

---

## 4. Adjacent & Connected Models in `schema.prisma`

| Model / Store | How Connected to Calendar |
|---|---|
| `Setting` (`scope`, `scopeId`, `group`, `key`, `valueJson`, `isSecret`) | Stores: (1) Tenant Calendar Categories (`group: "calendar"`, `key: "categories"`), (2) Public Booking Types & Appointments (`BookingConferencingService`), (3) Vault-encrypted Video Conferencing provider secrets (`zoom`, `google_meet`, `microsoft_teams`, `webex`, `jitsi`, `custom`), (4) Tenant & Platform External OAuth credentials/tokens (`google-calendar`, `outlook-calendar`). **Observation:** Storing relational-like objects (booking appointments) in `Setting` JSON blobs limits indexing, pagination, and foreign key integrity. |
| `WorkspaceTodo` | Read-projected onto Calendar (`sourceDomain: "todo"`); has `isTrash` soft-delete. |
| `LeaveRequest` | Read-projected onto Calendar (`status: "approved"`) AND optionally written via `CalendarSyncService` (`sourceModule: "leave"`). |
| `Holiday` | Read-projected onto Calendar (`status: "active"`). |
| `Notification` | Stores due reminder, invite, RSVP, update, cancel, and deletion notifications. |
| `AuditLog` | Stores `CALENDAR_EVENT` timeline (`action`, `actorId`, `entityId`). |
| `UserEmailEntityLink` | Links `UserEmailMessage` <-> `CalendarEvent` (`entityType: "calendar_event"`). |
| `Project` / `ProjectTask` / `CrmLead` / `CrmDeal` / `Helpdesk` | Push deadline events into `CalendarEvent` via `CalendarSyncService`. |
| `StatutoryCalendarTask` (`statutory_calendar_tasks`, `L9062`) | Standalone POSH/India compliance deadlines; **not** joined to `CalendarEvent`. |
| `PayCalendar` (`pay_calendars`, `L9988`) | Standalone Paydesk pay cycle configuration; **not** joined to `CalendarEvent`. |
| `EmployeeEvent` (`employee_events`) | HR career milestone/lifecycle log (joining/promotion/exit), **not** a Calendar table. |

---

## 5. Missing Dedicated Models for Enterprise External Sync

There are currently **no Prisma models** for external calendar synchronization state:
- No `ExternalCalendarAccount` / `CalendarSyncConnection` model (credentials are stored ad-hoc inside `Setting`).
- No `ExternalCalendarMapping` (`calendarEventId <-> provider + externalCalendarId + externalEventId + etag + syncToken`) to prevent loops and duplicates during 2-way Google/Outlook synchronization.
- No `ExternalCalendarWebhookChannel` model (push notification channel IDs, resource IDs, expiration timestamps).
