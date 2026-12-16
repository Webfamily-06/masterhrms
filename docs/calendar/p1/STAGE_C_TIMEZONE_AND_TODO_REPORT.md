# MasterHRMS Calendar P1 — Stage C Timezone, Rescheduling & Todo Lifecycle Report

**Date:** 2026-12-16  
**Files:** [calendar-reminder.scheduler.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/calendar-reminder.scheduler.ts), [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts), [calendar-sync.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/ecosystem/calendar-sync.service.ts), [todos.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/todos.routes.ts), [todo-notification.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/todo-notification.service.ts)

---

## 1. Canonical Timezone & DST Recurrence Reminders

- All date/time formatting in reminder notifications and emails now runs through `formatScheduleForTimeZone` backed by `resolveEffectiveTimezone(ev.timezone, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE)` (`"UTC"` fallback, zero `"Asia/Kolkata"` hardcoding or OS `.toLocaleTimeString()` leakage).
- Outputs explicit timezone abbreviations (`IST`, `UTC`, `EST`, `EDT`, `PST`, `PDT`) in reminder bodies and email templates.
- Recurring series reminders expand upcoming occurrences in the event's effective timezone using `CalendarRecurrenceService.expandSeries(ev, windowStart, windowEnd, exceptions, { timezone })` (without passing `maxCountOverride`, preserving series `COUNT` rules):
  - Spring-Forward (`America/New_York`, 2026-03-08): `09:00` local triggers reminder at `12:45Z` (`08:45 EDT`) instead of `13:45Z`.
  - Fall-Back (`America/New_York`, 2026-11-01): `09:00` local triggers reminder at `13:45Z` (`08:45 EST`), refusing premature trigger at `12:46Z`.
  - Active recurring series re-arm from `"processing"` -> `"pending"` after completing occurrence `k` while future occurrences remain, storing `dispatchedOccurrenceKeys` to guarantee unique per-occurrence identity until terminal completion.

## 2. Reminder Re-Arming & Cancellation on Event Mutation

- **`PUT /api/calendar/events/:id` (`calendar.routes.ts`):**
  - Computes `startDateChanged = Math.abs(existing.startDate.getTime() - targetStartDate.getTime()) > 1000` and `becomingCancelled = status === "cancelled" && existing.status !== "cancelled"`.
  - When `startDateChanged` and `!becomingCancelled`: automatically resets relative reminders (`customScheduledAt == null`) to `status: "pending", dispatchedAt: null, retryCount: 0, nextRetryAt: null, lastError: null, channelStatus: Prisma.JsonNull` **both** when `reminders` is supplied in the payload and when `reminders` is omitted! Unchanged absolute reminders (`customScheduledAt != null`) preserve their prior schedule and status.
  - When `becomingCancelled` (in `PUT` or `POST /cancel`): cancels all `pending`, `retryable_failure`, and `processing` reminders -> `status: "failed"`, `lastError: "Event cancelled"`, `nextRetryAt: null`.
- **`CalendarSyncService.upsertLinkedCalendarEvent`:**
  - When an existing synced source entity's deadline shifts (`Math.abs(existing.startDate - finalStart) > 1000`), re-arms or creates the synced reminder for `finalStart - 60m`, or expires it if the rescheduled time falls inside the past window.

## 3. WorkspaceTodo Lifecycle & Notification Fix

- **`parseTodoMeta` & `serializeTodoMeta` (`todos.routes.ts`):** Now parse and preserve `isTrash`, `isArchived`, and `status` cleanly so `PUT /api/todos/:id` edits never strip lifecycle flags.
- **`TodoNotificationService.resolveAssigneeDetails`:** Fixed user-type assignee email lookup (`assignee.type === "user" && assignee.id`) when no linked `Employee` record exists.
- **`processDueTodoReminders`:** Orders FIFO (`[{ dueDate: "asc" }, { id: "asc" }]`), excludes `completed`, `isTrash`, `isArchived`, `status IN ("cancelled", "archived")`, and invalid `dueDate` values, keys idempotency by `todo:${taskId}:${userId}:${reminderType}:${dueDateKey}` (so restoring a trashed Todo never duplicates the prior notification, while moving `dueDate` to a new date triggers cleanly), and tracks independent Email retries inside `Notification.metadataJson`.
