# MasterHRMS Calendar P1 — Stage C Concurrency & Locking Report

**Date:** 2026-12-16  
**Coordination Authority:** PostgreSQL (Zero Redis Dependency)

---

## 1. Locking Mechanism & Scope

- **Primitive Chosen:** **PostgreSQL transaction-scoped advisory locks (`pg_try_advisory_xact_lock(hashtext($1))`)** combined with **atomic conditional `updateMany` CAS (`WHERE id = $id AND status = $expectedStatus`)** inside short `prisma.$transaction` blocks.
- **Why Transaction-Scoped Locks (Not Session Locks):**
  - Session-level `pg_try_advisory_lock` binds to a single backend connection. In **PgBouncer transaction pooling** (Supabase port `6543`) and **Vercel serverless** environments, consecutive Prisma statements may execute on different backend connections or crash before explicit `pg_advisory_unlock`, causing leaked session locks or broken unlocks.
  - Transaction-scoped `pg_try_advisory_xact_lock` stays valid exclusively for the enclosing database transaction and **automatically releases on `COMMIT` or `ROLLBACK`**.

## 2. Lock Key Construction & Collision Considerations

| Operation | Lock Key Format | Collision Domain & Safety |
|---|---|---|
| Relational reminder claim / crash recovery | `cal_rem:${reminder.id}` | 36-char UUID entropy hashed via PostgreSQL `hashtext(text)` (32-bit signed int); even in a birthday-paradox collision inside the millisecond claim tx, Worker 2 gets atomic `locked = false` or `updateMany.count === 0` safely (zero duplicate dispatch) and releases on commit. |
| Legacy `<!--META:...-->` event lock | `cal_legacy_ev:${event.id}` | Per-event short serialization guard. |
| WorkspaceTodo reminder claim / email retry | `todo_rem:todo:${task.id}:${targetUserId}:${reminderType}:${dueDateKey}` | Unique tuple per task, recipient, deadline tier (`due-1d`/`due-2d`), and due date; allows unrelated Todos/tenants to run concurrently without blocking. |

## 3. Claim Lifecycle, Lease Expiration & Crash Recovery

1. **Short Claim Transaction (milliseconds):**
   - Acquire `pg_try_advisory_xact_lock(hashtext('cal_rem:' || r.id))`.
   - CAS transition `status IN ('pending', 'retryable_failure') -> 'processing'`, writing lease metadata into `channelStatus` (`claimToken: uuid`, `claimedAt`, `claimExpiresAt = now + 5m`, `occurrenceKey`).
   - Transaction commits immediately **before** slow external network I/O (SMTP/Pusher), releasing the Postgres connection and xact lock immediately so healthy concurrent workers process independent reminders concurrently without waiting!
2. **External Dispatch Outside Long DB Transaction:**
   - Slow SMTP and Pusher HTTP calls never hold PostgreSQL locks or idle transactions.
3. **Deterministic Crash Recovery (`recoverOrphanedClaims`):**
   - At tick start, finds `"processing"` rows where `updatedAt < now - 5m` OR `channelStatus.claimExpiresAt <= now`.
   - Inside locked tx, transitions expired rows from `"processing"` -> `"retryable_failure"` (`nextRetryAt: now`, `lastError: "Worker claim lease expired; recovered for retry"`), stripping stale lease fields while **preserving** any `channelStatus` delivery checkpoints already completed before crash.
   - Live workers holding unexpired leases (`claimExpiresAt > now` and `updatedAt >= cutoff`) are never preempted.
4. **Why Duplicate Logical Processing Is Prevented vs External Provider Reality:**
   - Inside MasterHRMS, only ONE worker can win `(pg_try_advisory_xact_lock + CAS updateMany count === 1)` for a given `(reminder, occurrence)` or `(todo, user, reminderType, dueDate)`.
   - External SMTP/HTTP providers can theoretically accept an email whose HTTP response drops before MasterHRMS commits the post-send `update`. Recording per-recipient `deliveredEmailUserIds` checkpoints minimizes the failure window to individual recipient messages, while honest delivery semantics recognize external network timeouts remain at-least-once at the SMTP wire layer.
5. **Live PostgreSQL Integration Verification Status:**
   - Verified in Vitest (`calendar-p1-stage-c-concurrency.test.ts`, `2/2` passing with simulated multi-worker xact locks, TX rollback, race contention, crash recovery, and tenant isolation).
   - **Multi-connection live PostgreSQL verification is PENDING** because `TEST_DATABASE_URL` is unset and `DATABASE_URL` targets remote Supabase. See `STAGE_C_DATABASE_REQUIREMENTS.md`.
