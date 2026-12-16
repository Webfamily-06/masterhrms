# MasterHRMS Calendar — Pre-Stage D Schema Change Proposal (Deferred / Requires Migration Approval)

**Date:** 2026-12-16  
**Governance Note:** Per Pre-Stage D database governance rules, zero edits were made to `server/prisma/schema.prisma`, and zero `prisma db push` / `prisma migrate` commands were executed.

---

## 1. Proposal 1 — Self-Referential Foreign Key & Cascade Delete for Recurring Series (`CAL-DEF-008`)

### Current Schema Limitation
- `CalendarEvent.recurringSeriesId` (`server/prisma/schema.prisma:5898`) is stored as a scalar `String?` without a Prisma relation or PostgreSQL foreign-key `ON DELETE CASCADE` constraint linking child exception rows back to their master series `CalendarEvent.id`.
- Application code in `CalendarService.deleteEvent` mitigates this via a transactional `deleteMany` of children prior to deleting the master, leaving no application-level bug during API deletes, while raw SQL master deletes outside the service would otherwise leave orphaned child exceptions.

### Recommended Minimum Schema Addition
```prisma
  recurringSeries   CalendarEvent?  @relation("CalendarEventSeries", fields: [recurringSeriesId], references: [id], onDelete: Cascade)
  seriesExceptions  CalendarEvent[] @relation("CalendarEventSeries")
```
- **Migration Risks:** Backfill check required first to null out or clean up any historical child rows whose `recurringSeriesId` references a previously deleted master `id`.

---

## 2. Proposal 2 — Normalized Appointment Booking Tables & Unique Slot Constraint (`CAL-DEF-006`)

### Current Schema Limitation
- `BookingType` and `AppointmentBooking` are persisted inside two tenant-level `Setting` JSON blobs.
- Multi-instance concurrency is currently serialized at the application layer using `pg_advisory_xact_lock` inside `PrismaBookingConferencingStore`, which avoids duplicate bookings in `BookingConferencingService` transactions but lacks relational query indexing and DB-level unique active slot enforcement.

### Recommended Minimum Schema Addition
- Introduce dedicated `BookingType` and `AppointmentBooking` Prisma models keyed by `(tenantId, hostUserId, startDate, endDate)` with relational FK to `CalendarEvent` (`linkedEventId`) and a partial/conditional unique index on `(tenantId, hostUserId, startDate)` where `status != 'cancelled'`.
- **Migration Risks:** Data migration script needed to extract existing `Setting` JSON booking records without losing historical confirmations.

---

## 3. Proposal 3 — Compound Performance Indexes (`CAL-DEF-020`)

### Recommended Indexes
- `CalendarEvent`: `@@index([tenantId, startDate, endDate])`, `@@index([tenantId, recurringSeriesId, originalStartTime])`, `@@index([tenantId, roomId, startDate, endDate])`
- `CalendarEventShare`: `@@index([recipientId, permission])`
- `CalendarEventReminder`: `@@index([status, scheduledAt])`
- `MeetingRoom`: `@@unique([tenantId, name])` (backing `P2002` duplicate protection already handled in routes)
- **Migration Risks:** Low; use `CREATE INDEX CONCURRENTLY` for large production tables during an approved maintenance window.
