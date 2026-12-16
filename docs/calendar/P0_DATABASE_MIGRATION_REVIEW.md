# MasterHRMS Calendar Module — P0 Database & Migration Review

**Date:** 2026-12-16  
**Scope:** Evaluation of `server/prisma/schema.prisma`, `server/prisma/migrations/`, and P0 database write integrity.

---

## 1. Schema & Migration History Findings

1. **Historical Provisioning Model:** As confirmed during forensic discovery, core Calendar and Meeting tables (`calendar_events`, `calendar_event_shares`, `calendar_event_reminders`, `meetings`, `meeting_rooms`, `meeting_types`, `meeting_attendees`, `meeting_minutes`, `meeting_action_items`, `zoom_meetings`) were provisioned previously via `prisma db push` and do not have baseline `CREATE TABLE` SQL files in `server/prisma/migrations/`.
2. **P0 Schema Decision — ZERO Schema Changes Executed:**
   - Inspection of `server/prisma/schema.prisma:5877-5962` confirmed that all columns needed for P0 remediation already exist:
     - `CalendarEvent`: `id`, `tenantId`, `userId`, `title`, `description`, `startDate`, `endDate`, `allDay`, `category`, `location`, `meetingLink`, `sourceModule`, `sourceId`, `sourceUrl`, `status`, `visibility`, `timezone`, `cancelledAt`, `cancelledById`, `recurrenceRule`, `recurringSeriesId`, `recurrenceEndType`, `recurrenceCount`, `recurrenceUntil`, `originalStartTime`, `roomId`.
     - `CalendarEventShare`: `id`, `eventId`, `recipientId`, `permission`, `rsvpStatus`, `sharedBy` (non-nullable), `respondedAt`.
     - `CalendarEventReminder`: `id`, `eventId`, `minutesBefore`, `channel`, `status`, `retryCount`, `maxRetries`, `nextRetryAt`, `lastError`, `channelStatus`, `dispatchedAt`, `customScheduledAt`, `customLabel`.
   - The silent bugs in `CalendarSyncService` were **application code mismatches** (passing nonexistent `tenantId`, `userId`, `remindAt` to `CalendarEventReminder`, and omitting required `sharedBy` on `CalendarEventShare`), NOT missing database columns.
   - Therefore, per P0.9 governance ("If a schema modification is not required to complete P0, do not make one"), **no Prisma schema modifications or SQL migrations were created or applied**, ensuring 100% zero downtime and zero risk to existing production tables or event rows.

---

## 2. Backward Compatibility & Historical Data Checks

- **Legacy `<!--META:...-->` Calendar & Todo Compatibility:** Both `GET /api/calendar/events` and `CalendarService.getEvents` preserve support for legacy `<!--META:...-->` shares/reminders and `parseTodoMeta` fields (`assignee`, `assignees`, `isTrash`) while enforcing relational precedence cleanly.
- **No Production DB Mutation Performed:** Zero `prisma db push`, `migrate`, `INSERT`, `UPDATE`, or `DELETE` commands were run against any live database during P0.

---

## 3. Production Warnings & Future Migration Advisory (P1/P2+)

Before adding database constraints in future phases (outside P0 scope):
1. **Before adding `@@unique([tenantId, sourceModule, sourceId])` on `calendar_events`:** Run a read-only duplicate detection query first to confirm zero duplicate `(tenant_id, source_module, source_id)` rows exist from prior race conditions, and deduplicate safely with retention of relational shares/reminders before applying a unique index.
2. **Wait for Explicit Authorization before `db push` / SQL Migrations:** Because existing Calendar/Meeting tables originate from `db push` rather than sequential Prisma migrations, running unreviewed `prisma migrate deploy` or `prisma db push --force-reset` against production would risk drift or destructive table drops. Any future schema additions (e.g., `ExternalCalendarMapping` in P3) should be delivered via additive `CREATE TABLE IF NOT EXISTS` migrations tested against a staging snapshot.
