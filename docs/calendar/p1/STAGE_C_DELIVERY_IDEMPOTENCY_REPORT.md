# MasterHRMS Calendar P1 — Stage C Delivery Idempotency Report

**Date:** 2026-12-16  
**Channels Covered:** `"in_app"` (DB `Notification` + Socket.IO + Pusher `calendar:reminder-due` / `notification:new`), `"email"` (`sendCalendarNotificationEmail` / `sendTodoNotificationEmail`), and `"both"`

---

## 1. Per-Channel & Per-Recipient State Machine (`CalendarEventReminder.channelStatus`)

Without adding any schema column, `CalendarEventReminder.channelStatus` (`Json?`) tracks durable per-occurrence checkpoints:

```json
{
  "claimToken": null,
  "claimedAt": null,
  "claimExpiresAt": null,
  "occurrenceKey": "master-1:2026-12-20T09:00:00.000Z",
  "in_app": "sent",
  "email": "failed",
  "deliveredInAppUserIds": ["user-hr", "user-emp"],
  "deliveredEmailUserIds": ["user-hr"],
  "dispatchedOccurrenceKeys": ["master-1:2026-12-13T09:00:00.000Z"],
  "occurrenceStates": {}
}
```

### Isolation Guarantees Verified
1. **Email succeeds, Pusher fails (`channel: "both"`):**
   - `email` commits as `"sent"` with `deliveredEmailUserIds` populated.
   - `in_app` remains `"failed"`, status transitions to `"retryable_failure"` (`nextRetryAt = now + 2^retryCount * 60_000`).
   - On subsequent retry (even after worker restart), `email === "sent"` skips `sendCalendarNotificationEmail` completely (`0` duplicate emails) and retries **only** Pusher/In-App.
2. **In-App/Pusher succeeds, Email fails (`channel: "both"`):**
   - `in_app` commits as `"sent"` with `deliveredInAppUserIds`.
   - On retry, `in_app === "sent"` skips `NotificationService.createNotification` and `PusherService.triggerUserEvent`, retrying **only** Email.
3. **Partial Multi-Recipient Email Failure:**
   - Recipient #1 succeeds -> added to `deliveredEmailUserIds`.
   - Recipient #2 fails -> **does not mark** `email = "sent"` (fixing the pre-Stage C 1/N false-success bug!).
   - Retry sends **only** to recipients absent from `deliveredEmailUserIds`.
4. **Recipient Without Email Address:**
   - If 0 recipients have an email address, `email` resolves cleanly to `"skipped"` instead of wedging `"both"` reminders in infinite failure loops.
5. **Notification-Level Guard ([notification.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/notification.service.ts)):**
   - Checks `(eventId, reminderId, occurrenceKey)` (and `idempotencyKey` for Todo reminders); marks returned duplicates via non-enumerable `__deduplicated` so `CalendarReminderScheduler` suppresses redundant `PusherService.triggerUserEvent`.
6. **Secret & Stack Redaction:**
   - All error logs and `lastError` DB writes pass through `sanitizeErrorMessage(...)` (`managed-scheduler.service.ts`), stripping passwords, Bearer tokens, JWTs, and stack traces before persistence/logging.
7. **Max Retry Exhaustion:**
   - When `currentRetries >= maxRetries` (default `3`), reminder transitions cleanly to terminal `"failed"` with redacted `lastError` and stops retrying without blocking newer queue entries.

## 2. Todo Delivery Idempotency

- `processDueTodoReminders` stores `{ idempotencyKey, dueDateKey, inAppSent, emailStatus, emailRetryCount, nextEmailRetryAt, lastError }` inside `Notification.metadataJson`:
  - First attempt creates `Notification` inside locked tx, fires Pusher once, then attempts Email.
  - If Email fails, retry claims `emailStatus = "processing"` on the **existing** `Notification` inside locked tx and retries **Email only** without creating a second In-App Notification or Pusher event.
