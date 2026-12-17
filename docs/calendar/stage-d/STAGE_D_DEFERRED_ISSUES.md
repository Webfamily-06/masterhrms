# MASTERHRMS Calendar Stage D — Deferred Issues & Blockers

**Date:** 2026-12-16  
**Governance Basis:** Stage D Section 3.2 (Strict Prohibitions) & Pre-Stage D Schema Proposal

---

## 1. Schema-Blocked Items (`BLOCKED_BY_SCHEMA`)

No Prisma schema edits, migrations, or `db push` commands were executed during Stage D per governance rules. The following schema items remain documented for a future authorized migration stage:

1. **Booking & Availability Normalization (`PRE_STAGE_D_SCHEMA_CHANGE_PROPOSAL.md` Proposal 2):**
   - `BookingTypeRecord` and `StoredBookingAppointment` remain persisted inside JSON values in the `Setting` table (`booking_types`, `booking_appointments`), serialized by app-layer `pg_advisory_xact_lock`.
   - **Limitation:** Lacks relational booking/availability tables, indexed date-range queries, and a SQL partial unique constraint on `(tenantId, hostUserId, startDate)`. Concurrent booking writes across decoupled DB configurations rely solely on application-layer locking + overlap checks rather than database unique-index enforcement.
2. **Recurring Series Cascade (`CalendarEvent.recurringSeriesId`, Proposal 1):**
   - Scalar column without database-level self-referential foreign key / `ON DELETE CASCADE`. Series deletion relies on application-layer transaction scoping.
3. **Calendar Query Indexes (Proposal 3):**
   - Composite `(tenantId, startDate, endDate)` and `CalendarEventShare(tenantId, recipientId)` index additions remain deferred to schema migration approval.

---

## 2. Live Infrastructure & Build Items Requiring Target Environment Validation

1. **Isolated Live PostgreSQL Integration Test Run:**
   - Because `server/.env` points to remote Supabase (`pooler.supabase.com`) and Section 3.2 forbids mutating remote production DB records or creating migrations, all backend/booking tests ran against isolated in-memory Prisma/TX mocks rather than live PostgreSQL (`pg_advisory_xact_lock`, Prisma `P2002` error mapping, and `Tenant.subscription` SQL join query).
   - **Recommended Pre-Release Gate:** Run an integration pass against a disposable local/staging PostgreSQL database migrated with `prisma migrate deploy` to verify the fixed `assertActivePublicTenant` Prisma query against live SQL.
2. **CMS Production Build (`next build`):**
   - Skipped overwriting `.next` because an active `next dev -p 3000 --webpack` process held `.next/dev/lock`. Although `tsc --noEmit` (`0` errors) and live dev webpack compilation succeeded for all Stage D pages in Playwright, `npm --prefix CMS run build` should be executed in CI / clean release build before production deployment.
3. **Pre-Existing ESLint Debt in Mixed Legacy Files:**
   - Newly authored and modularized Stage D files have `0` ESLint errors/warnings. Unmodified legacy sections in `hr/meetings/page.tsx`, `socket.ts`, `session.ts`, `leave-helpers.ts`, `mail-utility-panel.tsx`, `me/leave/team-calendar/page.tsx`, and `hr/payroll/calendar/page.tsx` retain pre-existing `@typescript-eslint/no-explicit-any` / `react-hooks` warnings/errors that predate Stage D and were left untouched outside scope.

---

## 3. External Integrations Intentionally Deferred (Stage E / Stage F)

1. **Google Calendar / Outlook Graph / iOS CalDAV 2-Way Sync:**
   - `/api/calendar/google-sync*` explicitly returns `{ implemented: false, deferred: true, status: "not_implemented" }`; the Web UI reports this honestly without faking background sync.
2. **Live External Conferencing OAuth Room Provisioning (Zoom / Google Meet / Microsoft Teams / Zoho / Livestorm / Whereby):**
   - Only `jitsi` provides live room join URLs (`readiness: "live"`, `isSimulated: false`). Non-Jitsi providers remain configuration/sandbox-planned (`readiness: "planned"`, `isSimulated: true`) until external SDK OAuth flows are implemented.
3. **ICS Bulk Import (`POST /api/calendar/import/ics`) & Backend Missing Endpoint:**
   - Backend currently supports `.ics` export only (single event and filtered feed); `.ics` bulk file import remains deferred (`CAL-DEF-005`).
4. **Global Navigation `page-tabs-store.ts` Child-Effect Ordering Bug:**
   - `CMS/src/components/ui/tabs.tsx` + `page-tabs-store.ts` registers parent `<Tabs>` owners in `useEffect` *after* static-label `<TabsTrigger>` child effects run. Workaround applied cleanly via `sidebarMenu={false}` on `/hr/meetings`; systemic fix in global `tabs.tsx` should be scheduled outside Calendar Stage D if desired across other HRMS pages.
