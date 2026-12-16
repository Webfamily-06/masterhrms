# MasterHRMS Calendar P1 — Stage C Scheduler Architecture

**Date:** 2026-12-16  
**Primary Files:** [calendar-reminder.scheduler.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/calendar-reminder.scheduler.ts), [index.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts), [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts)

---

## 1. Execution Modes (Persistent Node vs Vercel Serverless)

```
Persistent Node.js (`!isServerless && NODE_ENV !== "test"`):
  registerPlatformScheduledJobs()
    └─ registerCalendarReminderSchedule(ManagedSchedulerService)
         └─ jobKey: "calendar.reminders_tick" (intervalMs: 60_000, maxAttempts: 3, backoffBaseMs: 10_000)
              └─ CalendarReminderScheduler.runScheduledTick()
                   ├─ 1. recoverOrphanedClaims()
                   ├─ 2. processDueReminders()  [Relational + Recurring + Legacy META]
                   └─ 3. processDueTodoReminders() [WorkspaceTodo 1d / 2d deadlines]

Vercel Serverless (`VERCEL=1` or external scheduler):
  - No `setInterval` started (`CalendarReminderScheduler.start()` returns `{ started: false, reason: "serverless_mode" }`).
  - External Cron / Admin HTTP: POST `/api/calendar/reminders/process-due`
      -> Pre-auth validation (`evaluateInternalCronAuth` OR inline `requireAuth -> requireCalendarAdmin`)
      -> Bounded `CalendarReminderScheduler.runScheduledTick(scopedTenantId)`
```

## 2. FIFO Candidate Selection & Bounded Execution

1. **Candidate Fetch:** Fetches up to `max(maxPerTick * 2, 500)` rows in `status IN ("pending", "retryable_failure")`, ordered by `[{ nextRetryAt: "asc" }, { customScheduledAt: "asc" }, { id: "asc" }]` without pre-capping at `50` prior to `dueMs` computation.
2. **Occurrence Resolution & Expiry:**
   - Single / exception events: `dueMs = startDate - minutesBefore * 60_000`.
   - Absolute (`customScheduledAt`): `dueMs = customScheduledAt`.
   - Recurring masters (`recurrenceRule && !recurringSeriesId`): expands `[now - 24h, now + 45d]` in `effectiveTz` via `CalendarRecurrenceService.expandSeries` (honoring series `COUNT`/`UNTIL` and exception records, without overriding `COUNT`), selecting the earliest un-dispatched active occurrence.
   - Cancelled events -> immediately transitioned to `status: "failed"`, `lastError: "Event cancelled"`.
   - Non-recurring events whose window ended `> 24h` before `now` -> marked `status: "failed"`, `lastError: "EXPIRED_WINDOW"`.
3. **Strict FIFO Sort & Bounds:**
   - Eligible queue sorted ascending by `(dueMs, reminderId)`.
   - Processed in chunks of `batchSize` (default `50`), capped at `maxPerTick` (default `500`) and `executionBudgetMs` (default `20_000ms`) so overlapping serverless ticks settle cleanly within execution timeouts without dropping remaining queued items across ticks.

## 3. Observability & Health Telemetry

- `CalendarReminderScheduler.getHealthState()` returns live `SchedulerHealthState` (`jobKey`, `registeredWithManagedScheduler`, `localTimerActive`, `serverlessMode`, `inFlightTicks`, `totalTicks`, `totalDispatched`, `totalFailures`, `lastTickAt`, `lastSuccessAt`, `lastError`, `lastMetrics`).
- Each `processDueReminders` run emits structured `ReminderMetrics`: `queryDurationMs`, `batchDurationMs`, `totalDurationMs`, `lockAcquisitions`, `lockContentions`, `claimedCount`, `dispatchedCount`, `emailSentCount`, `emailFailedCount`, `inAppSentCount`, `inAppFailedCount`, `retryScheduledCount`, `recoveredClaimCount`, `expiredCount`, `oldestDueAgeMs`.
