# MasterHRMS Calendar P1 — Stage C Database Requirements & Integration Verification

**Date:** 2026-12-16  
**Prisma Schema Policy Honored:** Zero changes to `server/prisma/schema.prisma`, zero migrations, zero `prisma db push`, zero production database writes.

---

## 1. Stage C Capability Achieved on Existing Schema

All Stage C workstreams (`C1–C10`) were implemented **without** adding any table or column by reusing existing fields:
- `CalendarEventReminder.channelStatus` (`Json?`): Stores per-channel delivery state (`in_app`, `email`), per-recipient incremental sets (`deliveredInAppUserIds`, `deliveredEmailUserIds`), lease tokens (`claimToken`, `claimedAt`, `claimExpiresAt`), and bounded recurring occurrence checkpoints (`occurrenceKey`, `dispatchedOccurrenceKeys`, `occurrenceStates`).
- `CalendarEventReminder.status` (`VarChar(20)`): Cleanly represents `"pending"`, `"processing"`, `"retryable_failure"`, `"dispatched"`, and `"failed"`.
- `CalendarEventReminder.nextRetryAt`, `retryCount`, `maxRetries`, `lastError`, `dispatchedAt`, `updatedAt`.
- `Notification.metadataJson` (`Json?`): Stores Todo reminder `idempotencyKey`, `dueDateKey`, `inAppSent`, `emailStatus`, `emailRetryCount`, and `nextEmailRetryAt`.
- PostgreSQL `pg_try_advisory_xact_lock(hashtext($1))` via Prisma `$transaction`.

---

## 2. Live PostgreSQL Integration Verification Status: **PENDING**

- **Current Workspace Environment Check:**
  - `TEST_DATABASE_URL`: `UNSET`
  - `DATABASE_URL`: Points to remote Supabase pooler (`aws-0-ap-south-1.pooler.supabase.com:6543`) — strictly prohibited for automated tests.
- **Required Tests Once Safe Local PostgreSQL (`TEST_DATABASE_URL`) Is Available:**
  1. **Dual-Connection Concurrency Claim Test:** Open two separate PrismaClient instances against `TEST_DATABASE_URL`, race `Promise.all([worker1.processDueReminders(), worker2.processDueReminders()])` on one pending `CalendarEventReminder`, assert `totalDispatched === 1` and `lockContentions >= 1`.
  2. **Transaction Rollback Lock Release Test:** Hold `pg_try_advisory_xact_lock` in Connection A, abort TX with `ROLLBACK`, verify Connection B acquires the same key cleanly and claims the row.
  3. **JSONB Checkpoint Persistence & Orphan Recovery Test:** Persist partial `channelStatus` + expired `claimExpiresAt` via SQL/Prisma, run `recoverOrphanedClaims()`, and assert checkpoint survival + single Email retry without duplicate In-App `Notification` rows.
  4. **Concurrent Todo Idempotency Test:** Race two workers calling `processDueTodoReminders()` on an eligible `WorkspaceTodo`, assert `notifications` row count `=== 1`.

---

## 3. Optional Future Schema Enhancements (Deferred — Separate Approval Required If Desired)

For high-scale SQL index pushdown beyond bounded `take: 500` sweeps (not blocking current Stage C release):
1. Indexed `next_due_at TIMESTAMPTZ` & `claim_expires_at TIMESTAMPTZ` columns on `calendar_event_reminders` (`@@index([status, nextDueAt])`) to eliminate relative-offset candidate scanning at >100k pending reminders.
2. Dedicated `is_trash BOOLEAN`, `is_archived BOOLEAN`, and `lifecycle_status VARCHAR(30)` SQL columns on `workspace_todos` (`@@index([tenantId, completed, isTrash, dueDate])`) to move trash filtering from `description` text parsing into PostgreSQL B-tree indexes.
3. Optional unique partial index `(tenant_id, user_id, (metadata_json->>'idempotencyKey'))` on `notifications` where `(metadata_json->>'idempotencyKey') IS NOT NULL`.
