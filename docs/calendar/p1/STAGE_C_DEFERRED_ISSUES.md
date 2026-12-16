# MasterHRMS Calendar P1 — Stage C Deferred Issues & Infrastructure Boundary Log

**Date:** 2026-12-16  
**Scope:** Items intentionally excluded from Stage C per strict governance (Section 9) to keep Stages D, E, F, deployment config, and DB schema isolated.

---

## 1. Deliberately Excluded Infrastructure / Production Configuration Changes

1. **`vercel.json` / Vercel Production Cron Schedule:**
   - Not modified in Stage C (per Section 9). Once authorized for deployment, Vercel Cron can target `POST /api/calendar/reminders/process-due` (`Authorization: Bearer $CRON_SECRET`, every 1–5 minutes) with zero application code changes required.
2. **Environment Secrets (`.env` / Production `INTERNAL_CRON_SECRET` / `CRON_SECRET`):**
   - No `.env` or production Vercel environment variables were touched. Production deployment will need `CRON_SECRET` or `INTERNAL_CRON_SECRET` configured identically across runtime environments.
3. **Database Schema & Live PostgreSQL Concurrency Execution:**
   - Zero changes to `server/prisma/schema.prisma`. Multi-connection real PostgreSQL concurrency verification remains **PENDING** local `TEST_DATABASE_URL` availability (exact SQL/Prisma test list recorded in `STAGE_C_DATABASE_REQUIREMENTS.md`).

## 2. Deliberately Deferred to Stages D, E & F

4. **Stage D — Web CMS Calendar UI, Timezone Picker, Booking UI & React Query / Realtime Cache Sync:**
   - Updating `CMS/` to consume `GET /api/calendar/events/:id`, render enriched `shares` attendee info, align `calendar:reminder-due` / `calendar:synced` / `calendar:deleted` realtime listeners, and match React Query invalidation keys remains frozen until Stage D approval.
5. **Stage E — Mobile App Calendar Parity, Push Deep Linking & Native Sync:**
   - Updating `mobile-app/` Calendar screens, reminder sheets, and push notification tap routing (`/hr/calendar?eventId=...` vs `/me/calendar?eventId=...`) remains frozen until Stage E approval.
6. **Non-Blocking Todo Recurring-Due Check & WhatsApp ESS Sync (Carried Forward cleanly):**
   - `whatsapp-ess-engine.service.ts:240` direct DB leave update continues to project automatically via canonical `LeaveRequest` feed queries without duplicate reminder side effects.
