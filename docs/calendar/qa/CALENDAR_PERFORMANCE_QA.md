# MasterHRMS Unified Calendar — Performance & Scalability QA Report

**Audit Scope:** Database indexing, N+1 query patterns, Serverless JSON blob locking, Payload sizing, Client re-computation

---

## 1. Identified Performance & Scalability Findings (`CAL-DEF-018`, `CAL-DEF-020`)

| Area | Location | Observed Pattern | Risk / Impact | Defect ID |
|---|---|---|---|---|
| **Sequential N+1 Recipient / User Lookups** | `calendar.routes.ts`, `CalendarService.getEvents`, `TodoService.getTodoItems` | Sequential Prisma queries / loops when resolving recipient metadata across events, shares, and Todos | Degrades feed & mutation latency linearly with attendee/event count | `CAL-DEF-020` |
| **Missing Compound PostgreSQL Indexes** | `server/prisma/schema.prisma` (`CalendarEvent`, `CalendarEventShare`, `CalendarEventReminder`, `MeetingRoom`) | Missing composite query indexes aligned to `(tenantId, startDate, endDate)`, `(recipientId, status)`, `(eventId, sentAt)`, etc. | Full/broad index scans on multi-tenant calendar windows as volume grows | `CAL-DEF-020` |
| **`Setting` JSON Blobs for Bookings & Categories** | `BookingConferencingService` (`Setting` table blobs + in-memory `Map` lock `tenantLocks`), Category `Setting` RMW (`calendar.routes.ts:420,471,519`) | Entire booking catalog/appointment list serialized in single `Setting` rows; in-memory lock does not coordinate serverless replicas | Lost updates, lock contention, unbounded JSON growth per tenant | `CAL-DEF-006`, `CAL-DEF-018`, `CAL-DEF-020` |
| **Employee Feed Over-Fetching** | `CalendarService.getEvents` / `/api/v1/me/calendar/events` | Returns up to 300 employees' DOB/joining dates/emails inside employee calendar responses | Inflated payload size & unnecessary PII transfer | `CAL-DEF-018` |
| **Mobile Recipient/Category Truncation vs Pagination** | `mobile-app/app/sheets/calendar-event-form.tsx:191, 205` | Slices categories at 14 and recipients at 12 without `?q=` server search | Workaround truncation instead of debounced server search | `CAL-DEF-017` |
| **Live Dual-Connection Load & Lock Benchmarking** | PostgreSQL advisory lock (`pg_try_advisory_xact_lock`) & multi-replica scheduler contention | `TEST_DATABASE_URL` unset (`DATABASE_URL` is remote Supabase) | **UNVERIFIED** — requires isolated local Postgres benchmark | `CAL-DEF-020` |
