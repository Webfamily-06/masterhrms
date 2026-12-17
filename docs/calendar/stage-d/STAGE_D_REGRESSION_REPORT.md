# MASTERHRMS Calendar Stage D — Regression Report

**Date:** 2026-12-16  
**Preserved Baselines:** P0, Stage A, Stage B, Stage C, Pre-Stage D

---

## 1. Backend Regression Verification (`server/`)

All 27 pre-existing Vitest test files plus 1 new Stage D backend verification file passed (**28/28 files, 124/124 tests, 0 failures, 0 skipped**) after all backend security and contract fixes:

- **P0 Core & Security (`calendar-p0.test.ts` — 17 tests, `calendar-pre-d-security.test.ts` — 5 tests):** Tenant isolation, private-event non-bypass for HR/Admin, mobile `/me/meetings` contracts, and non-gating of built-in Calendar on external add-ons all pass unchanged.
- **Stage A Timezone & Recurrence (`calendar-p1-stage-a.test.ts` — 13 tests, `calendar-pre-d-recurrence.test.ts` — 4 tests):** RRule parsing (`DAILY`/`WEEKLY`/`MONTHLY`/`YEARLY`/`INTERVAL`), `this_occurrence` / `this_and_following` / `entire_series` semantics, and IANA conversions pass cleanly.
- **Stage B Unified Feed & Cross-Module Sync (`calendar-p1-stage-b-api.test.ts`, `-feeds.test.ts`, `-security.test.ts`, `-sync.test.ts` — 8 tests):** Composite feed normalization, leave/project/CRM/helpdesk sync hooks, and share pruning pass cleanly.
- **Stage C Reminder Scheduler (`calendar-p1-stage-c-*.test.ts` — 11 tests):** Cron pre-auth, lock concurrency, `customScheduledAt` preservation, todo reminders, and per-channel delivery tracking pass cleanly.
- **Pre-Stage D Booking, Auth, Sharing, Validation & Export Security (`calendar-pre-d-*.test.ts` — 15 tests):** Note: Verified `BookingConferencingService.computeAvailableSlots` preserves historical pre-Stage D mock test dates unless `options?.publicOnly === true` is passed by public endpoints, so all existing pre-Stage D booking unit tests pass without relaxing any assertion.
- **Mail Subsystem Regression (`gmail-tls-mail`, `icloud-mail-publish`, `mail-credential-crypto`, `mail-module-features`, `mail-oauth`, `mailbox-enterprise`, `microsoft-graph-mail` — 48 tests):** All 7 non-Calendar regression suites pass (one transient `5004ms` CPU contention timeout observed on `mail-oauth` during an earlier overloaded run did not recur in the standalone post-edit verification run where `mail-oauth` passed in `2020ms`).

---

## 2. Web Regression Verification (`CMS/`)

All 14 pre-existing CMS Calendar Node tests continue to pass without modification alongside 10 new Stage D tests (**24/24 passed**):

- `calendar-api-contract.test.ts` (5/5): Preserved `parseRRuleToFormState` exact 5-key shape while adding `parseRRuleInterval`, kept `/book` URL format on `/hr/meetings`, kept `Calendar:*` Socket.IO listener signatures intact in `socket.ts`.
- `calendar-cache-invalidation.test.ts` (2/2): Socket.IO `socket.on`/`socket.off` and `unified-chat-app.tsx` canonical query invalidation contracts intact.
- `calendar-date-bucketing.test.ts` (4/4): UTC late-evening and `@db.Date` all-day bucketing and timezone fallback preserved without forcing `Asia/Kolkata`.
- `calendar-event-hydration.test.ts` (3/3): RRULE form hydration and Stage B share envelope unwrapping preserved.

---

## 3. Side Observations Outside Stage D Code Mutability Scope

- **Global `PageTabsMenu` Mount Order:** During Stage D testing on `/hr/meetings`, we observed that `CMS/src/components/ui/tabs.tsx` registers page-level `<Tabs>` owners inside a parent `useEffect`, which runs *after* child `<TabsTrigger>` `useEffect`s on initial mount (`page-tabs-store.ts`). Static-label tabs never re-triggered registration while `<TabsList>` was hidden. Remediated safely for Calendar/Meetings via `sidebarMenu={false}` on `/hr/meetings` without mutating global navigation primitives (`tabs.tsx` / `page-tabs-store.ts`), leaving global refactoring out of Stage D scope.
