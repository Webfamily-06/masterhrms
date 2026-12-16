# MasterHRMS Calendar Module — P1 Reminder Scheduler Reliability Review

**Date:** 2026-12-16  
**Scope:** `CalendarReminderScheduler` (`server/src/services/calendar-reminder.scheduler.ts`), `POST /api/calendar/reminders/process-due` (`calendar.routes.ts:3475`), `PUT /api/calendar/events/:id` (`1837-1924`), `CalendarSyncService` (`150-164`), and `ManagedSchedulerService` (`server/src/services/scheduler/managed-scheduler.service.ts`)

---

## 1. Classification: Actual Defects vs Architectural Improvements (No Redis Needed)

| Area | Issue | Classification | Root Cause & Current Evidence |
|---|---|---|---|
| **Trigger Pre-Auth Block & Serverless Idle** | Production cron cannot call `POST /api/calendar/reminders/process-due` without a user JWT, and `isServerless` skips `start()` | **Actual Critical Defect** | `index.ts:1285` disables `CalendarReminderScheduler.start()` when `VERCEL=1`; `calendarRouter.use(requireAuth, resolveTenantContext)` (`calendar.routes.ts:217`) rejects unauthenticated cron calls before line `3477` (`allowInternalCron: true`) runs. |
| **Queue Starvation & Missing `orderBy`** | Future reminders >50 starve immediately-due reminders | **Actual Critical Defect** | `processDueReminders` (`calendar-reminder.scheduler.ts:170-197`) passes `take: 50` over `[-24h, +30d]` with **no `orderBy`**; same un-ordered `take: 100` in `processDueTodoReminders` (`565-576`). |
| **Todo & Legacy Reminder Concurrency Race** | Multiple instances duplicate due Todo & legacy META reminders | **Actual Critical Defect** | `processDueTodoReminders` (`552-679`) and legacy META loop (`438-542`) perform non-atomic read-then-send with zero Postgres advisory lock or claim column. |
| **Partial `"both"` Retry Duplication** | Retrying a partial `"both"` failure re-sends already-succeeded channel (`email` or Pusher) | **Actual High Defect** | `calendar-reminder.scheduler.ts:268-369` ignores `r.channelStatus` when retrying; `PusherService.triggerUserEvent` runs outside `NotificationService` on every attempt; partial email failure across recipients can set `emailSuccess = true` when only 1/N succeeded (`349`). |
| **Stale Reminders on `startDate` Reschedule** | Moving an event's date/time leaves relative reminders `"dispatched"` or at old `customScheduledAt` | **Actual High Defect** | `PUT /api/calendar/events/:id` (`1904-1908`) ignores `ev.startDate` deltas when `isUnchanged` checks only `minutesBefore`/`channel`, and skips re-arming when `reminders` is omitted; `CalendarSyncService` ignores reminders on update. |
| **Stale `"retryable_failure"` After Cancel & Trashed Todos** | Cancelled `"retryable_failure"` rows remain active; trashed Todos not filtered cleanly | **Actual High Defect** | `POST /cancel` (`2608-2611`) resets `status: "pending"` only; `PUT` cancelling sets no reminder status; `parseTodoMeta` (`todos.routes.ts:65-184`) omits `isTrash`. |
| **Wrong Timezone in Reminder Messages** | Notification/email dates render in server OS timezone (`UTC`) instead of `ev.timezone` | **Actual High Defect** | `calendar-reminder.scheduler.ts:235-240, 335-341` call `.toLocaleString()` without `{ timeZone: ev.timezone || tenant.timezone }`. |
| **Hardcoded `/hr/calendar` Action URL & Legacy META Silent Email Drop** | Employees click `/hr/calendar`; legacy META skips email entirely | **Actual Medium Defect** | `calendar-reminder.scheduler.ts:288, 503` & `lib/email.ts:1446`; legacy loop (`438-542`) has `emailSuccess = false` hardcoded. |
| **Recurring Series Follow-up Occurrences** | Reminders fire only for root `ev.startDate`, never later occurrences | **Actual High Defect** | `processDueReminders` matches strictly on `event.startDate`, ignoring `event.recurrenceRule` expansions. |
| **Unified `ManagedSchedulerService` Telemetry** | `CalendarReminderScheduler` has its own `setInterval` outside `ManagedSchedulerService` | **Architectural Improvement** | Registering the job in `ManagedSchedulerService` provides run logs, backoff diagnostics, and `/api/scheduler` visibility without inventing new infra. |

---

## 2. Concurrency & Multi-Instance Safety Analysis (Postgres vs Redis)

**Conclusion: Redis is NOT required.** MasterHRMS runs on PostgreSQL (Supabase), and `calendar.routes.ts:1439, 2245` already proves `pg_advisory_xact_lock` works in production. Introducing Redis for a single cron lock would add unjustified operational dependency without solving persistence.

**Target PostgreSQL Concurrency Design:**
1. **Worker-Level Advisory Lock (`pg_try_advisory_lock`):**
   - At the start of `runTick()`, acquire a dedicated transaction-independent or session/sub-batch Postgres advisory lock (`SELECT pg_try_advisory_lock(hashtext('calendar_reminder_scheduler_tick'))`), releasing in `finally`. If another server instance or overlapping cron HTTP request holds the lock, skip immediately (`{ skipped: true, reason: "lock_held" }`), preventing multi-instance races cleanly!
2. **Row-Level Atomic Claim (Retained & Hardened):**
   - Relational `CalendarEventReminder` keeps atomic `updateMany` (`where: { id: r.id, status: { in: ["pending", "retryable_failure"] } }` -> `{ status: "processing" }`), plus orphan recovery (>5 min `"processing"`) guarded inside the advisory-locked tick.
3. **Todo Idempotency Guard (`processDueTodoReminders`):**
   - Combine the outer advisory lock with batched `(userId, sourceType: "todo_reminder", todoId)` lookup before dispatching AND wrap individual notification creation in idempotent checks so concurrent HTTP manual triggers or multi-instance workers can **never** double-notify on a Todo due date.

---

## 3. Partial `"both"` Delivery & Retry State Machine

When `channel === "both"`:
- Parse existing `prevChannelStatus = parseJson(r.channelStatus)` (`{ inApp?: "sent" | "failed", email?: "sent" | "failed" | "skipped", deliveredEmailRecipients?: string[] }`).
- **Step 1 (`in_app`):** Only run if `prevChannelStatus.inApp !== "sent"`. Call `NotificationService.createNotification(...)` for each recipient, and emit `PusherService.triggerUserEvent` + `broadcastToUser` **only** when `createNotification` returns a newly inserted notification (not a deduplicated existing row). Set `inAppState = allTargetsOk ? "sent" : "failed"`.
- **Step 2 (`email`):** Only run if `prevChannelStatus.email !== "sent"`. Track `deliveredEmailRecipients` incrementally so if recipient #1 succeeded and recipient #2 threw transient SMTP timeout on attempt 1, retry attempt 2 emails ONLY recipient #2 (`remainingRecipients = targets.filter(t => !delivered.includes(t.id))`). Set `emailState = remainingFailed === 0 ? "sent" : "failed"`.
- **Completion Decision:**
  - Single `"in_app"` succeeds iff `inAppState === "sent"`.
  - Single `"email"` succeeds iff `emailState === "sent"`.
  - `"both"` succeeds iff `inAppState === "sent" && emailState === "sent"`.
  - Persist updated `{ inApp: inAppState, email: emailState, deliveredEmailRecipients }` into `r.channelStatus` on **both** `"dispatched"` AND `"retryable_failure"`/`"failed"`, ensuring retries never duplicate delivered channels or recipients.

---

## 4. Reschedule, Cancellation, Recurring Series & FIFO Ordering

1. **FIFO Batching & No Starvation:**
   - Process pending/retryable reminders in cursor/batches of `100` sorted ascending by `nextRetryAt ASC NULLS FIRST, event.startDate ASC` (or computed `effectiveTriggerAt`), looping up to a bounded safe batch ceiling per tick (e.g., 500 reminders) so future non-due rows at day +25 never block due rows today.
   - Overdue reminders whose `startDate < now - 24h` (and `customScheduledAt < now - 24h`) that are still `"pending"` are marked `"failed"` (`lastError: "EXPIRED_WINDOW"`) so queues never accumulate dead rows.
2. **Automatic Rescheduling (`PUT /events/:id` & `CalendarSyncService`):**
   - Inside `PUT /events/:id`, detect `startDateChanged = Math.abs(existing.startDate.getTime() - nextStartDate.getTime()) > 1000`.
   - When `startDateChanged`:
     - Update/re-arm relative reminders (where `!customScheduledAt`) -> `status: "pending", retryCount: 0, nextRetryAt: null, dispatchedAt: null, channelStatus: null` whenever new `nextStartDate - minutesBefore * 60_000 > now` (if no `reminders` array was provided, update existing DB reminder rows in place; if `reminders` was provided, update `isUnchanged` to factor in `startDateChanged`).
   - Same inside `CalendarSyncService.upsertLinkedCalendarEvent` when `finalStart` changes for an existing linked event.
3. **Cancellation & Trash Cleanup:**
   - Both `POST /events/:id/cancel` AND `PUT /events/:id` (`status === "cancelled"`) cancel all `"pending"` and `"retryable_failure"` reminders (`status: "failed"`, `lastError: "Event cancelled"`).
   - `parseTodoMeta` (`todos.routes.ts`) exposes `isTrash: Boolean(parsed.isTrash)` cleanly so trashed Todos are reliably skipped.
4. **Timezone & Role-Aware Link Formatting:**
   - Format notification body & email schedule strings using `formatInTimeZone(ev.startDate, ev.timezone || tenantTimezone || "Asia/Kolkata")` including timezone suffix.
   - Set notification `actionUrl` per recipient (`isRecipientHr ? "/hr/calendar" : "/me/calendar"`, never hardcoded `"/hr/calendar"` for employees), and pass canonical `ev.recurringSeriesId || ev.id` in metadata.
5. **Pre-Auth Internal Cron Route Fix:**
   - Mount/allow `POST /api/calendar/reminders/process-due` with `x-internal-cron-secret` / `Bearer $CRON_SECRET` check **before** `requireAuth` (identical pre-auth placement pattern as `/public/bookings`), while non-secret requests still pass `requireAuth -> resolveTenantContext -> requireCalendarAdmin`. Run both `processDueReminders()` and `processDueTodoReminders()` when invoked via cron.
