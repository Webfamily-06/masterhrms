# MasterHRMS Calendar P1 — Stage C Pre-Implementation Audit

**Date:** 2026-12-16  
**Authorized Scope:** Stage C ONLY (Calendar Reminder Scheduler Reliability, FIFO Processing, PostgreSQL Atomic Claims & Concurrency, Per-Channel Delivery Idempotency, Event Rescheduling, Todo Lifecycle, Timezone Accuracy, Secure Internal Cron Auth, `ManagedSchedulerService` Integration)  
**Frozen Scope:** Stages D (CMS Web), E (Mobile), F (Release), Prisma schema changes, migrations, `db push`, `vercel.json`, `.env`, and production changes remain STRICTLY PROHIBITED.

---

## 1. Existing Scheduler & Registration Architecture

- **Primary Scheduler Service:** [calendar-reminder.scheduler.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/calendar-reminder.scheduler.ts) (`CalendarReminderScheduler`, class lines `104-680`).
- **Bootstrap Registration:** [index.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts):
  - `isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT)` (`line 9`).
  - When `!isServerless && process.env.NODE_ENV !== "test"` (`line 1285`), `index.ts` starts standalone `CalendarReminderScheduler.start()` (`line 1298`) and `ManagedSchedulerService.startAll()` (`line 1306`); shutdown stops both (`lines 1357-1359`).
  - `CalendarReminderScheduler.start()` (`lines 108-124`) uses an in-process `setInterval(..., 60000)` with a module-level `schedulerTimer` guard (only prevents duplicate calls within the same process/module instance, **outside** `ManagedSchedulerService` registry in `server/src/services/scheduler/managed-scheduler.service.ts`).
  - `registerPlatformScheduledJobs()` (`index.ts:1085-1278`) registers platform jobs on `ManagedSchedulerService`, **currently excluding `CalendarReminderScheduler`**.

---

## 2. Reminder Persistence Model & Schema Capabilities / Limitations

From [schema.prisma](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/schema.prisma):
- **`CalendarEventReminder` (`lines 5940-5962`):**
  - Columns: `id`, `eventId`, `minutesBefore`, `channel` (`"email" | "in_app" | "both"`), `status` (`VarChar(20)`, default `"pending"`), `retryCount`, `maxRetries`, `nextRetryAt`, `lastError` (`VarChar(500)`), `channelStatus` (`Json?`), `dispatchedAt`, `customScheduledAt`, `customLabel`, `createdAt`, `updatedAt`.
  - Indexes: `@@index([eventId])`, `@@index([status, customScheduledAt])`, `@@index([status, nextRetryAt])`.
- **`WorkspaceTodo` (`lines 5830-5848`):**
  - Columns: `id`, `tenantId`, `userId`, `title`, `description`, `completed`, `priority`, `tag`, `dueDate`, `createdAt`, `updatedAt`. No dedicated SQL `isTrash`, `isArchived`, `status`, or `reminderState` column; soft metadata lives inside `<!--TODO_META:{...}-->` in `description`.
- **`Notification` (`lines 6682-6700`):**
  - Columns: `id`, `tenantId`, `userId`, `title`, `body`, `module`, `channel`, `linkTo`, `readAt`, `metadataJson`, `createdAt`. No DB unique constraint on `metadataJson` keys; deduplication is application-enforced.
- **Schema Capabilities Sufficient for Stage C (No Migration Needed):**
  - `CalendarEventReminder.channelStatus` (`Json?`), `status` (`VarChar(20)` — fits `"pending"`, `"processing"`, `"retryable_failure"`, `"dispatched"`, `"failed"`, `"cancelled"`), `retryCount`, `maxRetries`, `nextRetryAt`, `lastError`, `dispatchedAt`, and `updatedAt` are **already present in PostgreSQL** and can persistently store:
    - Per-channel status (`in_app: "sent" | "failed" | "n/a"`, `email: "sent" | "failed" | "skipped" | "n/a"`).
    - Per-recipient incremental delivery sets (`deliveredInAppUserIds`, `deliveredEmailUserIds`) for partial-failure isolation.
    - Claim lease metadata (`claimToken`, `claimedAt`, `claimExpiresAt`).
    - Recurring occurrence tracking (`dispatchedOccurrenceKeys`, `occurrenceStates`, `lastOccurrenceKey`).
- **Documented Structural Limitations (Non-Blocking for Stage C Logic, Documented for Future Consideration):**
  1. `CalendarEventReminder` stores 1 configuration row per rule (`eventId`), not 1 row per recurring occurrence, and lacks an indexed SQL `nextDueAt` / `claimExpiresAt` column (requiring bounded window queries + deterministic JS sort / occurrence state persistence in `channelStatus`).
  2. `WorkspaceTodo` stores trash/archive/status inside `description` text (`<!--TODO_META:...-->`), preventing SQL index pushdown for `isTrash` / `isArchived`.

---

## 3. Existing Delivery Channels

- **In-App + Realtime:**
  - `NotificationService.createNotification` ([notification.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/notification.service.ts):28-155) inserts into `Notification`, emits Socket.IO `notification:new` / `tenant:notification`, fires `PusherService.triggerUserEvent(..., "notification:new", ...)`, plus background Web Push and Native Push (`trackBackgroundTask`). Has basic 7-day `Notification.findMany` idempotency check only when both `metadata.eventId` and `metadata.reminderId` are set (no `occurrenceKey`, no `TODO_REMINDER` idempotency inside `NotificationService`).
  - `CalendarReminderScheduler` also calls `PusherService.triggerUserEvent(ev.tenantId, uid, "calendar:reminder-due", ...)` directly on every attempt (ignoring whether `in_app` already succeeded!).
- **Email:**
  - `sendCalendarNotificationEmail` ([lib/email.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/email.ts):1418) and `sendTodoNotificationEmail` (`1604`). Note `sendCalendarNotificationEmail` defaults `calendarUrl` to `/hr/calendar` (`line 1446`).

---

## 4. Current Concurrency, Vercel Serverless & Cron Security Analysis

1. **PgBouncer / Serverless Connection Compatibility:**
   - Session-level `pg_try_advisory_lock` is unsafe across PgBouncer transaction pooling and Vercel serverless instances because sessions are not guaranteed to stay pinned across separate Prisma calls.
   - `calendar.routes.ts:2623` establishes transaction-scoped locking (`SELECT pg_advisory_xact_lock(hashtext($1))`) inside `prisma.$transaction`. Using **`pg_try_advisory_xact_lock(hashtext($1))`** (non-blocking, auto-released on transaction commit/rollback) paired with short atomic DB claim transitions (`WHERE status IN ('pending','retryable_failure') OR (status = 'processing' AND updated_at < leaseCutoff)`) is safe on both PgBouncer and Vercel serverless.
2. **Pre-Auth Internal Cron Rejection Bug (`calendar.routes.ts` & `calendar-auth.ts`):**
   - `calendarRouter.use(requireAuth, resolveTenantContext)` (`calendar.routes.ts:233`) runs BEFORE `/reminders/process-due` (`line 3888`), so internal cron calls (`x-internal-cron-secret` / `CRON_SECRET`) fail with `401 Unauthorized` before `requireCalendarAdmin({ allowInternalCron: true })` ever runs!
   - Even if cron bypassed `requireAuth`, `line 3898` executes `const tenantId = req.user!.tenantId!`, crashing with `TypeError` when `req.user` is undefined, and only invokes `processDueReminders`, never `processDueTodoReminders`.

---

## 5. Confirmed Stage C Root Causes & Implementation Plan

| Workstream | Confirmed Defect / Root Cause | Stage C Remediation Plan |
|---|---|---|
| **C1 / C2 FIFO Ordering & Starvation** | `calendarEventReminder.findMany` (`take: 50`, window `[-24h, +30d]`) has **no `orderBy`** (`calendar-reminder.scheduler.ts:170-197`), allowing future non-due rows to starve overdue/due reminders; `processDueTodoReminders` (`take: 100`) also lacks `orderBy` (`565-576`); no cancelled/deleted Todo filtering beyond partial `isTrash`. | Query bounded candidate batches ordered deterministically by `(customScheduledAt asc / event.startDate asc, id asc)`, process due items FIFO in bounded batches (`batchSize`, `maxBatchesPerTick`), mark expired past-window (`> 24h`) unsent reminders safely, exclude `status: "cancelled"`, and process upcoming due occurrences for recurring series (`recurrenceRule != null`). |
| **C3 Concurrency & Atomic Claims** | Only `CalendarEventReminder` has `updateMany`; orphan recovery runs unguarded outside a lock; legacy META reminders and `processDueTodoReminders` have **zero atomic claim/lock protection** (`lines 438-679`), causing multi-instance duplicates. | Add transaction-scoped claim coordinator using `pg_try_advisory_xact_lock` when raw SQL is available + conditional atomic `updateMany` with lease token (`claimToken`, `claimExpiresAt`), orphan lease recovery (`processing` past TTL), and transaction-locked Todo idempotency insertion before dispatch. |
| **C4 / C5 Channel Idempotency & Failure Isolation** | `channelStatus` is written (`lines 366-380`) but **never read on retry**! Retrying `"both"` when Pusher failed resends Emails (and vice-versa); partial email failures set `emailSuccess = true` (`line 349`) when only 1/N succeeded. | Enforce per-channel & per-recipient state machine reading `channelStatus` (`in_app`, `email`, `deliveredInAppUserIds`, `deliveredEmailUserIds`). Isolate Email errors from Pusher/In-App errors; track attempt count, sanitized `lastError` (never logging tokens/secrets), backoff, and max-retry exhaustion (`failed`). |
| **C6 Event Reschedule Re-Arming & Recurrence** | `PUT /api/calendar/events/:id` (`2283-2298`, `2708-2727`) skips re-arming relative reminders when `startDate` changes (whether `reminders` omitted or unchanged rule re-submitted); `POST /cancel` (`2988`) only cancels `"pending"`, leaving `"retryable_failure"` active; `CalendarSyncService` ignores reminders when linked event `startDate` changes. | Detect `startDateChanged` & `becomingCancelled` in `PUT /events/:id` and `CalendarSyncService`; re-arm relative reminders (`!customScheduledAt`) -> `pending` while preserving absolute `customScheduledAt` rules; cancel both `pending`, `retryable_failure`, and `processing` on cancel; track recurring occurrence IDs (`${eventId}:${occurrenceStartIso}`) cleanly. |
| **C7 Todo Lifecycle & `parseTodoMeta`** | `parseTodoMeta` (`todos.routes.ts:65-184`) and `serializeTodoMeta` omit `isTrash`, `isArchived`, `status`; `PUT /todos/:id` strips them on edit; Todo idempotency key lacks `dueDate` so rescheduled Todos never remind again. | Extend `parseTodoMeta` / `serializeTodoMeta` to parse & preserve `isTrash`, `isArchived`, `status`; skip trashed, archived, cancelled, completed, invalid-date, or past-window Todos; include due-date key in Todo idempotency key (`todo:${id}:${userId}:${type}:${dueKey}`) with per-channel Email retry tracking in notification metadata. |
| **C8 Timezone Accuracy** | `calendar-reminder.scheduler.ts` lines `235-240`, `335-341`, `634` use `.toLocaleString()` / `.toLocaleTimeString()` / `.toISOString().slice()` without `calendar-timezone.ts`, rendering OS timezone instead of `ev.timezone || tenant.timezone || "UTC"`. | Format all notification and email schedule dates/times in `resolveEffectiveTimezone(ev.timezone, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE)` using `Intl.DateTimeFormat` with explicit timezone abbreviation (`formatReminderTimeContext`), and schedule recurring occurrence reminders DST-safely via `CalendarRecurrenceService`. |
| **C9 Internal Cron Authentication** | `POST /api/calendar/reminders/process-due` sits below `calendarRouter.use(requireAuth)` -> fails `401` before secret validation; crashes with undefined `req.user.tenantId`. | Mount `/reminders/process-due` **before** `requireAuth` (or dispatch via pre-auth internal-cron middleware supporting `x-internal-cron-secret`, `x-cron-secret`, or `Authorization: Bearer` against `INTERNAL_CRON_SECRET` / `CRON_SECRET` with SHA-256 `timingSafeEqual`, method & `Content-Type` validation, `sensitiveEndpointLimiter`), falling back cleanly to `requireAuth -> resolveTenantContext -> requireCalendarAdmin` when no cron secret header is present. |
| **C10 `ManagedSchedulerService` Integration** | Standalone `setInterval` (`CalendarReminderScheduler.start()`) runs outside `ManagedSchedulerService` (`index.ts:1298`), lacking health/run observability. | Export `registerCalendarReminderSchedule(ManagedSchedulerService)` (`jobKey: "calendar.reminders_tick"`), wire into `registerPlatformScheduledJobs()` in `index.ts` (avoiding dual timers if `CalendarReminderScheduler.start()` is also called), expose `getHealthState()` and structured observability metrics, and keep serverless mode free of `setInterval`. |

---

## 6. Files Requiring Modification & Test Scope

- **Files to Modify (Backend Only):**
  - `server/src/services/calendar-reminder.scheduler.ts`
  - `server/src/routes/calendar.routes.ts`
  - `server/src/lib/calendar-auth.ts`
  - `server/src/services/ecosystem/calendar-sync.service.ts`
  - `server/src/routes/todos.routes.ts`
  - `server/src/services/notification.service.ts` (occurrence-aware idempotency check & optional metadata update helper for Todo email retry)
  - `server/src/index.ts` (register `calendar.reminders_tick` on `ManagedSchedulerService`, remove duplicate timer path)
- **New Test Suites (`server/src/tests/`):**
  - `calendar-p1-stage-c-scheduler.test.ts`
  - `calendar-p1-stage-c-concurrency.test.ts`
  - `calendar-p1-stage-c-delivery.test.ts`
  - `calendar-p1-stage-c-todo.test.ts`
  - `calendar-p1-stage-c-cron.test.ts`
  - `calendar-p1-stage-c-timezone.test.ts`
- **Regression Baseline Preserved:** P0 (`17/17`), Stage A (`13/13`), Stage B (`8/8`), Full `server` Vitest suite (`84/84` across `13` files).

**Explicit Confirmation:** Stage C ONLY is authorized. Zero schema modifications, zero CMS/Mobile changes, zero deployment/Git mutations will occur.
