# MasterHRMS Calendar P1 — Stage C Cron Security Report

**Date:** 2026-12-16  
**Endpoint:** `POST /api/calendar/reminders/process-due`  
**Files:** [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts), [calendar-auth.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/calendar-auth.ts)

---

## 1. Pre-Auth Route Ordering Fix

- **Pre-Stage C Bug:** `POST /reminders/process-due` sat below `calendarRouter.use(requireAuth, resolveTenantContext)`. Any external serverless cron call lacking a user JWT was immediately rejected with `401 Unauthorized` by `requireAuth` before secret verification could execute. Additionally, the old handler dereferenced `req.user!.tenantId!` (crashing internal cron calls with `500 TypeError`).
- **Stage C Fix:** Mounted `calendarRouter.all("/reminders/process-due", sensitiveEndpointLimiter, ...)` **before** `calendarRouter.use(requireAuth, resolveTenantContext)`.

## 2. Request Authentication & Hardening Flow

1. **HTTP Method Enforcement:** Non-`POST` requests receive `405 { code: "METHOD_NOT_ALLOWED" }` immediately.
2. **Rate Limiting:** Protected by `sensitiveEndpointLimiter`.
3. **Content-Type Validation:** When payload is present (`content-length > 0` or parsed keys), non-`application/json` payloads receive `415 { code: "UNSUPPORTED_MEDIA_TYPE" }`. Empty POST triggers (e.g., `curl -X POST` with no body) remain valid.
4. **Constant-Time Cron Secret Verification (`evaluateInternalCronAuth`):**
   - Evaluates server-side `INTERNAL_CRON_SECRET` / `CRON_SECRET` (never hardcoded, never logged, never returned in errors/responses).
   - Supports `x-internal-cron-secret`, `x-cron-secret`, or Vercel's standard `Authorization: Bearer <secret>` using fixed-width SHA-256 `crypto.timingSafeEqual` digests so secret length never leaks via timing side channels.
   - Any explicit cron header (`x-internal-cron-secret` / `x-cron-secret`) with missing server secret or mismatched value fails closed with `401 { code: "INVALID_CRON_SECRET" }` without falling through to user session auth.
   - Arbitrary browser headers (e.g., `x-cron-trigger: true`) do **not** bypass auth.
   - Optional `tenantId` query/body parameter for internal cron runs is regex-validated (`400 INVALID_TENANT_ID`); if omitted, cron sweeps all tenants cleanly via `CalendarReminderScheduler.runScheduledTick(undefined)`.
5. **Authenticated Administrator Path Preserved:**
   - Requests without cron credentials delegate inline through `requireAuth -> resolveTenantContext -> REMINDER_PROCESS_ADMIN_GUARD`, executing strictly scoped to `req.user!.tenantId!` (regular employees continue receiving `403`, verified by P0 & Stage C tests).

## 3. Local-Only Verification Instructions (No `.env` or Vercel Changes)

```powershell
# Temporary process-scoped secret in a single terminal session (never committed):
$env:INTERNAL_CRON_SECRET = "local-dev-ephemeral-secret"
Invoke-RestMethod -Method POST -Uri "http://localhost:5000/api/calendar/reminders/process-due" `
  -Headers @{ "x-internal-cron-secret" = $env:INTERNAL_CRON_SECRET; "Content-Type" = "application/json" }
```
