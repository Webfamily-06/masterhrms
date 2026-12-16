# MasterHRMS Calendar P1 — Stage C Implementation Report

**Date:** 2026-12-16  
**Stage:** P1 Stage C — Calendar Reminder Scheduler Reliability, Multi-Instance Safety, Delivery Idempotency & Serverless Cron  
**Status:** COMPLETED & VERIFIED LOCALLY (Awaiting Explicit Stage D Approval)  
**Production Policy:** Zero Git commits/pushes, zero branch merges, zero Vercel deployments, zero Prisma schema edits/migrations/`db push`, zero `.env` or `vercel.json` modifications, zero CMS/Mobile edits.

---

## 1. Defects & Root Causes Remediated

| Workstream | Confirmed Pre-Stage C Defect | Implemented Stage C Fix |
|---|---|---|
| **C1 / C2 FIFO Scheduling & Starvation Prevention** | `processDueReminders` queried `take: 50` with zero `orderBy` across a `[-24h, +30d]` window, allowing future non-due rows to starve due items; `processDueTodoReminders` lacked deterministic `orderBy`. | Expanded candidate fetch window with deterministic `orderBy`, computed exact `effectiveDueMs` (including recurring series & `customScheduledAt`), sorted strictly FIFO by `(dueMs ASC, reminderId ASC)`, processed bounded chunks (`batchSize` / `maxPerTick` / `executionBudgetMs`), excluded/failed `cancelled` events, and expired dead non-recurring `> 24h` reminders (`EXPIRED_WINDOW`). |
| **C3 Concurrency & Atomic Claims** | Only `CalendarEventReminder` used bare `updateMany`; orphan recovery ran unlocked; legacy META & Todo reminders had zero lock/claim protection; session-level locks are unsafe across PgBouncer/Vercel. | Added `tryAcquireXactLock` using PostgreSQL transaction-scoped `pg_try_advisory_xact_lock(hashtext($1))` + atomic CAS `updateMany` with lease token (`claimToken`, `claimExpiresAt`) inside `$transaction`; guarded orphan recovery per expired lease (`recoverOrphanedClaims`) preserving prior channel checkpoints; wrapped Todo notification insertion in transaction-scoped `pg_try_advisory_xact_lock`. |
| **C4 / C5 Channel Idempotency & Failure Isolation** | `channelStatus` was written but ignored on retry (`"both"` re-sent Email when only Pusher failed and vice-versa); partial 1/N Email delivery falsely marked `emailSuccess = true`. | Added per-channel & per-recipient checkpointing in `channelStatus` (`in_app`, `email`, `deliveredInAppUserIds`, `deliveredEmailUserIds`, `occurrenceStates`, `dispatchedOccurrenceKeys`); isolated Email vs In-App/Pusher retries; sanitized errors via `sanitizeErrorMessage`; exhausted attempts transition to terminal `failed`. |
| **C6 Event Reschedule Re-Arming & Recurrence** | `PUT /events/:id` skipped re-arming relative reminders when `startDate` moved; `POST /cancel` ignored `retryable_failure`/`processing`; `CalendarSyncService` ignored deadline moves; recurring series fired once and stopped. | `PUT /events/:id` and `CalendarSyncService.upsertLinkedCalendarEvent` automatically re-arm relative reminders on `startDate` shift while preserving unchanged absolute (`customScheduledAt`) rules; both `PUT` cancellation and `POST /cancel` invalidate `pending`, `retryable_failure`, and `processing`; recurring series track `occKey` and re-arm master until series end. |
| **C7 Todo Lifecycle & `parseTodoMeta`** | `parseTodoMeta`/`serializeTodoMeta` omitted `isTrash`, `isArchived`, `status`; Todo idempotency lacked `dueDate`, blocking rescheduled reminders and dropping `isTrash` on edits. | Updated `TodoMeta`, `parseTodoMeta`, `serializeTodoMeta`, and `PUT /api/todos/:id` to preserve `isTrash`, `isArchived`, `status`; fixed `TodoNotificationService.resolveAssigneeDetails` user-type lookup; scoped Todo idempotency key by `dueDateKey` with independent Email retry state. |
| **C8 Timezone Accuracy** | Scheduler formatted dates using OS local `.toLocaleString()` / `.toISOString().slice()`. | Added `formatScheduleForTimeZone` built on `calendar-timezone.ts` (`ev.timezone -> tenant.timezone -> "UTC"`), resolving DST transitions accurately via `CalendarRecurrenceService.expandSeries`. |
| **C9 Secure Internal Cron Auth** | `POST /api/calendar/reminders/process-due` sat below `calendarRouter.use(requireAuth)` -> blocked external cron with `401`, crashed on `req.user!.tenantId!`, and omitted Todo sweep. | Mounted `/reminders/process-due` **before** `requireAuth` via `evaluateInternalCronAuth` (SHA-256 constant-time secret check, method/Content-Type/tenantId validation, `sensitiveEndpointLimiter`), running `runScheduledTick` cleanly while preserving Admin access via inline auth delegation. |
| **C10 `ManagedSchedulerService` Integration** | Standalone `setInterval` ran outside `ManagedSchedulerService`, lacking run history & health telemetry. | Exported `registerCalendarReminderSchedule(ManagedSchedulerService)` (`jobKey: "calendar.reminders_tick"`), wired into `registerPlatformScheduledJobs()` (`index.ts`), prevented dual timers via `start()` guard, kept `VERCEL` serverless free of timers, and exposed `getHealthState()`. |

---

## 2. Verification & Remaining Limitations

- **Verified:** `npx tsc --noEmit` (`0` errors), `SERVER_DIST_OK`, and **19/19** test files (**97/97** tests, `0` failed, `0` skipped) via Vitest.
- **Database Integration Limitation:** `TEST_DATABASE_URL` is unset and `DATABASE_URL` points to the remote Supabase pooler (`aws-0-ap-south-1.pooler.supabase.com:6543`); therefore no production DB mutations were run and multi-connection live PostgreSQL verification remains **PENDING** local test DB setup (detailed in `STAGE_C_DATABASE_REQUIREMENTS.md` and `STAGE_C_CONCURRENCY_AND_LOCKING_REPORT.md`).
