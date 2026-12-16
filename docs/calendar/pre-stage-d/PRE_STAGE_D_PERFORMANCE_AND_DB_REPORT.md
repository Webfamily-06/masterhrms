# MasterHRMS Calendar — Pre-Stage D Performance & Database Hardening Report (`CAL-DEF-020`)

**Date:** 2026-12-16  
**Status:** APPLICATION BATCHING APPLIED; SCHEMA INDEXES & LIVE DUAL-CONNECTION PG TESTS BLOCKED BY FREEZE/ENV

---

## 1. Application-Layer Performance Optimizations Applied

- **Batched Share Recipient Resolution (`server/src/lib/calendar-feed-helpers.ts`):**
  - Replaced sequential N+1 user/employee recipient lookups with batched `prisma.user.findMany` and `prisma.employee.findMany` calls inside `resolveCanonicalShareRecipients`.
- **Self-Service Feed Data Minimization (`server/src/services/calendar.service.ts`):**
  - Reduced milestone/employee projection payload and query cap when `isHR` is `false` on `/api/v1/me/calendar/events`.
- **Multi-Instance Transaction & Advisory Locking (`server/src/services/booking-conferencing.service.ts`, `calendar.routes.ts`):**
  - Added PostgreSQL transaction propagation (`AsyncLocalStorage`) and `pg_advisory_xact_lock` on booking slot allocation and recurring event split room mutations.

---

## 2. Environment & Schema Constraints (Explicitly Documented)

1. **`TEST_DATABASE_URL` Unset (`UNSET`):**
   - Multi-instance live PostgreSQL concurrency verification against two independent connections (`pg_try_advisory_xact_lock` and `FOR UPDATE SKIP LOCKED` race testing) cannot run locally without writing to the remote Supabase `DATABASE_URL` (prohibited by governance).
   - Multi-instance concurrency coverage remains mocked-store verified in Vitest (`calendar-p1-stage-c-concurrency.test.ts`), with live dual-connection integration deferred to an isolated local/CI PostgreSQL instance.
2. **Database Schema & Compound Indexes Frozen:**
   - Missing compound SQL indexes on `CalendarEvent`, `CalendarEventShare`, `CalendarEventReminder`, and `MeetingRoom` and normalized tables for `BookingType`/`AppointmentBooking` require Prisma schema changes/migrations, which are prohibited in Pre-Stage D and documented in `PRE_STAGE_D_SCHEMA_CHANGE_PROPOSAL.md`.
