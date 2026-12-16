# MasterHRMS Calendar P1 — Stage C Risk & Regression Report

**Date:** 2026-12-16  
**Scope:** Non-regression verification across P0, Stage A, Stage B, Mail modules, and residual Stage C risks.

---

## 1. Complete Regression Matrix (`19/19` Files — `97/97` Tests Pass)

| Module / Phase | Verified Command & Result | Regression Status |
|---|---|---|
| **P0 Security, Privacy & Billing Boundary** | `calendar-p0.test.ts` -> **17/17 PASS** | Zero regressions (`403` employee block on `/reminders/process-due`, private isolation, billing add-on boundary intact). |
| **Stage A Timezone, DST Recurrence & ICS Export** | `calendar-p1-stage-a.test.ts` -> **13/13 PASS** | Zero regressions (`Asia/Kolkata`, `UTC`, `NY`, `LA`, leap-year boundaries, exception non-duplication). |
| **Stage B Feeds, Single-Event API, Collab Security & Sync** | `calendar-p1-stage-b-{feeds,api,security,sync}.test.ts` -> **8/8 PASS** | Zero regressions across all 4 Stage B test matrices. |
| **Stage C Scheduler, Concurrency, Delivery, Todo, Cron & TZ** | `calendar-p1-stage-c-{scheduler,concurrency,delivery,todo,cron,timezone}.test.ts` -> **13/13 PASS** | All 7 Stage C test matrices (`A–G`) verified via service & Express router paths. |
| **Mail & Existing Modules** | `microsoft-graph-mail`, `mail-credential-crypto`, `gmail-tls-mail`, `mail-module-features`, `icloud-mail-publish`, `mail-oauth`, `mailbox-enterprise` -> **46/46 PASS** | Zero regressions across Mail, Todo, and Core modules. |
| **Server TypeScript & `dist` Artifact** | `npx tsc --noEmit` + `npx tsc` (`SERVER_DIST_OK`) -> **Exit 0 (`0` errors)** | Clean build verified after final edit. |

---

## 2. Residual Operational Risks

| Risk | Severity | Current Mitigation & Recommended Follow-Up |
|---|---|---|
| **Multi-Connection Live PostgreSQL Tests Pending** | Medium | Stage C uses `pg_try_advisory_xact_lock` + atomic CAS; live dual-connection PostgreSQL concurrency remains **PENDING** because no safe local `TEST_DATABASE_URL` is configured here (`DATABASE_URL` targets remote Supabase). Run isolated multi-connection PG integration suite once `TEST_DATABASE_URL` is available. |
| **SMTP Wire Timeout Between Accept & DB Update** | Low (External Physics) | Per-recipient `deliveredEmailUserIds` checkpoints narrow exposure to 1 recipient; if an SMTP relay accepts a message and the TCP response drops before DB commit, that recipient may receive 1 duplicate email on retry (`at-least-once` external provider semantics). |
| **Legacy `<!--META:...-->` Events Without Relational Rows** | Low | Protected by per-event transaction lock (`cal_legacy_ev:${ev.id}`) and `NotificationService` idempotency, but lacks relational `channelStatus` granular per-recipient Email checkpoints until backfilled/migrated onto `CalendarEventReminder` rows. |
