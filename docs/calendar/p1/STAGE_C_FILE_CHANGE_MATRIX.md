# MasterHRMS Calendar P1 — Stage C File Change Matrix

**Date:** 2026-12-16  
**Scope:** Stage C Server & Documentation Files ONLY (Zero Prisma schema, CMS, or Mobile edits).

---

## 1. Stage C Backend Source Files Modified

| Action | Relative Path | Functions / Classes Modified | Reason & Implementation Summary | Associated Stage C Tests |
|---|---|---|---|---|
| **Modified** | `server/src/services/calendar-reminder.scheduler.ts` | `CalendarReminderScheduler`, `formatScheduleForTimeZone`, `registerCalendarReminderSchedule`, `recoverOrphanedClaims`, `claimReminderAtomic`, `processDueReminders`, `processDueTodoReminders`, `runScheduledTick`, `getHealthState` | FIFO ordering without starvation, transaction-scoped `pg_try_advisory_xact_lock` + atomic lease claiming, crash recovery, independent per-channel & per-recipient idempotency (`channelStatus`), recurring occurrence tracking without `COUNT` override, timezone-accurate formatting via `calendar-timezone.ts`, Todo lifecycle checks, error redaction, `ManagedSchedulerService` registration, serverless safety & metrics. | `scheduler.test.ts`, `concurrency.test.ts`, `delivery.test.ts`, `todo.test.ts`, `timezone.test.ts` |
| **Modified** | `server/src/lib/calendar-auth.ts` | `timingSafeSecretEqual`, `evaluateInternalCronAuth`, `requireCalendarAdmin` | Constant-time SHA-256 cron secret comparison supporting `x-internal-cron-secret`, `x-cron-secret`, and `Authorization: Bearer <secret>` without secret length leakage or arbitrary header spoofing. | `cron.test.ts`, `calendar-p0.test.ts` |
| **Modified** | `server/src/routes/calendar.routes.ts` | Pre-auth `calendarRouter.all("/reminders/process-due", ...)`, `PUT /events/:id`, `POST /events/:id/cancel` | Moved `/reminders/process-due` above `requireAuth` with `405`/`415`/`400`/`401`/`403` enforcement and `runScheduledTick` support; added relative reminder re-arming on reschedule and `"retryable_failure"` / `"processing"` cancellation on event cancel/`PUT` cancel. | `cron.test.ts`, `todo.test.ts`, `calendar-p0.test.ts` |
| **Modified** | `server/src/services/ecosystem/calendar-sync.service.ts` | `CalendarSyncService.upsertLinkedCalendarEvent` | Automatically re-arms or expires linked reminders when a synced CRM/Project/Helpdesk/Leave deadline shifts across runs inside `$transaction`. | `todo.test.ts`, `calendar-p1-stage-b-sync.test.ts` |
| **Modified** | `server/src/routes/todos.routes.ts` | `TodoMeta`, `parseTodoMeta`, `serializeTodoMeta`, `PUT /:id` | Preserves `isTrash`, `isArchived`, and `status` across Todo metadata round-trips so editing or restoring tasks never loses trash/archive/cancel flags. | `todo.test.ts` |
| **Modified** | `server/src/services/todo-notification.service.ts` | `TodoNotificationService.resolveAssigneeDetails` | Fixes `user`-type creator/assignee lookup when resolving `User.email` without a linked `Employee` row. | `todo.test.ts` |
| **Modified** | `server/src/services/notification.service.ts` | `NotificationService.createNotification` | Adds occurrence-aware (`occurrenceKey`) and `idempotencyKey` duplicate detection + non-enumerable `__deduplicated` signal so retries never emit duplicate Pusher alerts. | `delivery.test.ts`, `todo.test.ts` |
| **Modified** | `server/src/index.ts` | `registerPlatformScheduledJobs`, startup block | Registers `registerCalendarReminderSchedule(ManagedSchedulerService)` and removes redundant standalone `CalendarReminderScheduler.start()` call on server boot. | `scheduler.test.ts` |

---

## 2. Stage C Test Suites Created

1. `server/src/tests/calendar-p1-stage-c-scheduler.test.ts`
2. `server/src/tests/calendar-p1-stage-c-concurrency.test.ts`
3. `server/src/tests/calendar-p1-stage-c-delivery.test.ts`
4. `server/src/tests/calendar-p1-stage-c-todo.test.ts`
5. `server/src/tests/calendar-p1-stage-c-cron.test.ts`
6. `server/src/tests/calendar-p1-stage-c-timezone.test.ts`

---

## 3. Stage C Documentation Deliverables (`docs/calendar/p1/`)

All 12 required deliverables created under `docs/calendar/p1/`:
`STAGE_C_PRE_IMPLEMENTATION_AUDIT.md`, `STAGE_C_IMPLEMENTATION_REPORT.md`, `STAGE_C_SCHEDULER_ARCHITECTURE.md`, `STAGE_C_CONCURRENCY_AND_LOCKING_REPORT.md`, `STAGE_C_DELIVERY_IDEMPOTENCY_REPORT.md`, `STAGE_C_CRON_SECURITY_REPORT.md`, `STAGE_C_TIMEZONE_AND_TODO_REPORT.md`, `STAGE_C_TEST_RESULTS.md`, `STAGE_C_FILE_CHANGE_MATRIX.md`, `STAGE_C_RISK_AND_REGRESSION_REPORT.md`, `STAGE_C_DATABASE_REQUIREMENTS.md`, `STAGE_C_DEFERRED_ISSUES.md`.
