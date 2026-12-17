# MASTERHRMS Calendar Stage D — Public Appointment Booking Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/app/book/[tenantId]/[slug]/page.tsx` (`36` LOC)
- `CMS/src/components/calendar/public-booking-client.tsx` (`1,014` LOC)
- `server/src/routes/calendar.routes.ts` (`assertActivePublicTenant` fix + `workspaceName`/`workspaceLogoUrl`)
- `server/src/services/booking-conferencing.service.ts` (`SLOT_IN_PAST` guard + realtime emission)

---

## 1. Critical Backend Blocker Resolved Before Wiring UI

During Phase 0 forensic audit, `assertActivePublicTenant` (`server/src/routes/calendar.routes.ts`) was found selecting `status` directly on `model Tenant`, which does not exist in `server/prisma/schema.prisma` (`status` resides on `TenantSubscription`). On live PostgreSQL, all 4 public routes crashed with `500 PrismaClientValidationError`.

- **Remediated in Stage D (Zero Schema Changes):** Updated `assertActivePublicTenant` to query `Tenant.id` plus `subscription: { select: { status: true } }` (retaining fallback support for unit test mocks) and updated `GET /public/bookings/:tenantId/:slug` to expose only safe, non-PII workspace branding (`workspaceName`, `workspaceLogoUrl`).
- **Past Date/Slot Enforcement:** Added `options?.publicOnly === true` filtering in `computeAvailableSlots` and past-slot rejection (`400 SLOT_IN_PAST`) in `bookAppointment` (`server/src/services/booking-conferencing.service.ts`).

---

## 2. Public Route & Unauthenticated Security Model

- **Route Location:** `CMS/src/app/book/[tenantId]/[slug]/page.tsx` sits outside `(workspace)`, so unauthenticated external visitors are never redirected to `/login` by `WorkspaceShell`, nor gated on paid external calendar add-ons (`google-calendar`/`outlook-calendar`).
- **Zero Auth Token Injection:** `publicFetchJson` uses native `fetch` directly without injecting `Authorization: Bearer` headers (`calendar-stage-d-integration.test.ts` verified).
- **Minimal Exposure:** Displays only booking type metadata (`title`, `description`, `hostName`, `durationMinutes`, buffers, daily cap, `conferenceProvider`, `workspaceName`), weekly availability schedule highlights, live server-computed slots, visitor timezone display `<Select>`, confirmation screen, downloadable `.ics`, and `?cancelToken=` cancellation (`POST /api/calendar/public/bookings/:tenantId/cancel/:cancelToken`).
- **Conflict, Duplicate Submission & Rate-Limit Handling:**
  - `submitLockRef` prevents double-click duplicate `POST` calls while in flight.
  - `409` (`SLOT_ALREADY_BOOKED`, `DUPLICATE_BOOKING`, `HOST_CALENDAR_CONFLICT`) renders an explicit warning alert and automatically refreshes `GET .../slots?date=` (verified in Playwright Scenario A & `02-public-booking-confirmed.png`).
  - `422 PROVIDER_NOT_CONFIGURED` renders a clear actionable notice without fabricating join links.

---

## 3. Documented Schema / Concurrency Limitation

As documented in `PRE_STAGE_D_SCHEMA_CHANGE_PROPOSAL.md` Proposal 2, booking types (`booking_types`) and confirmed appointments (`booking_appointments`) are currently stored as JSON arrays in the `Setting` table serialized with app-layer `pg_advisory_xact_lock` rather than dedicated normalized SQL tables with a partial unique index on `(tenantId, hostUserId, startDate)`. Therefore, multi-instance DB-constraint uniqueness is a **schema-deferred item** (`BLOCKED_BY_SCHEMA`), and Stage D does not claim database-level unique constraint enforcement beyond the existing advisory-lock + transactional overlap checks.
