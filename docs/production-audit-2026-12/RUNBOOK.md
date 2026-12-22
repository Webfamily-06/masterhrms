# MasterHRMS — Production Operations, Observability & Incident Runbook

**Maintainer:** Platform & SRE Engineering  
**Applies To:** `server/` (Express + Prisma + Supabase PostgreSQL), `CMS/` (Next.js 16), `mobile-app/` (Expo React Native)  
**Compliance References:** `CHK-11.09`, `CHK-12.03`, `CHK-12.07`

---

## 1. Observability Endpoints & Telemetry Stack

| Signal | Mechanism / Endpoint | Auth Requirement | Key Fields / Labels |
| :--- | :--- | :--- | :--- |
| **Structured JSON Logs** | `pino` (`server/src/lib/logger.ts`) → stdout | Internal log drain (Datadog / Axiom / Vercel) | `reqId`, `trace_id`, `span_id`, `tenantId`, `userId`, `statusCode`, `durationMs` (auto-redacts `authorization`, `cookie`, `password`, `token`, `pan`, `aadhaar`, `bankAccountNumber`) |
| **Prometheus RED/USE Metrics** | `GET /metrics` & `GET /api/metrics` | `X-Metrics-Token` / `Authorization: Bearer $METRICS_TOKEN` or SuperAdmin | `http_requests_total`, `http_request_duration_seconds`, `http_requests_in_flight`, `nodejs_eventloop_lag_p99_seconds`, `external_api_requests_total`, `external_api_circuit_breaker_state` |
| **Liveness Probe** | `GET /health/live` | Public | Stays `200 OK` (`alive`/`draining`) during graceful shutdown so orchestrators don't SIGKILL mid-drain |
| **Readiness Probe** | `GET /health/ready` | Public | Flips `503` immediately on `SIGTERM` or DB ping > `1000ms` |
| **Diagnostics & Telemetry** | `GET /health/diag` | `x-diag-token` | Memory RSS/Heap, Event Loop p99 lag, active handles, crypto diagnostics, Sentry/OTel state |
| **Queue Health** | `GET /api/health/queues` | `x-diag-token` or SuperAdmin | `Outbox`, `EmailOutbox`, login worker queue, lockout tracker |
| **Distributed Tracing** | W3C `traceparent` header (`server/src/lib/logger.ts` + `telemetry.ts`) | Automatic | Propagated end-to-end across CMS → Express → outbound `resilientFetch` calls |
| **Error Tracking** | Sentry bridge (`SENTRY_DSN`, `server/src/lib/telemetry.ts`) | Env `SENTRY_DSN` | Tagged with Git release SHA, `trace_id`, `request_id`, `tenantId` |

---

## 2. Symptom-Based Alert Thresholds (Actionable Pager Rules)

| Severity | Alert Condition | Metric / Log Query | Immediate Action |
| :---: | :--- | :--- | :--- |
| **SEV-1** | **5xx Error Rate > `0.5%`** for 5m | `sum(rate(http_requests_total{status_code=~"5.."}[5m])) / sum(rate(http_requests_total[5m])) > 0.005` | Inspect Pino `http_request_error` logs by `reqId`/`trace_id`, check `/health/ready`, initiate code rollback if caused by recent deploy. |
| **SEV-1** | **Readiness Failure (`/health/ready` ≠ 200)** for 1m | Synthetic probe on `/api/health/ready` | Check Supabase PostgreSQL status, PgBouncer pooler `:6543` saturation, and `DATABASE_URL` credentials. |
| **SEV-2** | **API p95 Latency > `300ms`** for 10m | `histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 0.3` | Check `nodejs_eventloop_lag_p99_seconds`, slow Prisma queries, and `external_api_duration_seconds`. |
| **SEV-2** | **DB Pool Utilization > `85%`** for 5m | Supabase `pg_stat_activity` vs `max_connections` | Verify `PRISMA_CONNECTION_LIMIT` (`<= 5` serverless, `<= 15` server) and confirm `DATABASE_URL` uses `:6543?pgbouncer=true`. |
| **SEV-2** | **Event Loop p99 Lag > `100ms`** for 5m | `nodejs_eventloop_lag_p99_seconds > 0.1` | Check for synchronous CPU spikes, PDF/Excel export storms, or runaway regexes. |
| **SEV-2** | **Circuit Breaker `OPEN`** on critical provider | `external_api_circuit_breaker_state == 2` | Check provider status (Resend, Razorpay, WhatsApp, Zoom, Google/Microsoft OAuth); core writes stay queued safely in Outbox. |
| **SEV-3** | **Dead-Letter Queue Growth** (`FAILED` / `dead_letter`) | `GET /api/health/queues` & Admin Scheduler/Webhook DLQ | Inspect failure reasons (4xx permanent vs transient outage), fix tenant credentials, replay eligible DLQ jobs. |

---

## 3. Expand-and-Contract Zero-Downtime Database Migration Policy (`CHK-12.07`)

**NON-NEGOTIABLE RULE:** Never execute destructive single-step DDL (`DROP TABLE`, `DROP COLUMN`, `RENAME COLUMN`, or narrowing type changes) in a live release.

1. **Phase 1 — Expand:** Ship an additive migration (`ADD COLUMN ... NULL`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`). Deploy migration using `DIRECT_URL` (`npm run prisma:migrate:deploy`). Old and new app code both work cleanly.
2. **Phase 2 — Dual-Write & Backfill:** Deploy application code writing to both old and new columns/tables; backfill historical rows in throttled batches.
3. **Phase 3 — Switch Reads:** Deploy application code reading exclusively from the new column/table.
4. **Phase 4 — Contract (Separate Later Release):** Only after confirming zero reads/writes to the deprecated column and zero rollback need, remove the old column in a dedicated cleanup migration.

### Rollback Policy (NEVER Auto-Down-Migrate)
- **Application Rollback:** Instantly promote the previous Vercel deployment or container image (`vercel rollback` / K8s `kubectl rollout undo`). Because all migrations are strictly additive (Expand-and-Contract), the previous binary remains 100% schema-compatible.
- **Database Policy:** **Never** run destructive down-migrations in production (`DROP TABLE`/`DROP COLUMN` risks irreversible tenant data loss). Always fix forward with a corrective additive migration or restore from Supabase PITR only during catastrophic corruption.

---

## 4. Incident Triage Checklist (First 5 Minutes)

1. **Confirm Blast Radius:** Check `/api/health/live`, `/api/health/ready`, and `GET /metrics` (`5xx` rate, p95 latency, circuit breakers).
2. **Correlate by `X-Request-Id` / `trace_id`:** Take the `requestId` from the failing client response and filter Pino logs.
3. **Check Recent Deploy:** Compare `VERCEL_GIT_COMMIT_SHA` against `git log -n 5`; if spike started right after deploy, roll back application immediately.
4. **Check DB & Workers:** Verify Supabase pooler connections (`pg_stat_activity`), active locks (`pg_locks`), and `ManagedSchedulerService` job run states.
5. **Communicate & Postmortem:** Record root cause, timeline, affected tenants, and regression test added to prevent recurrence.
