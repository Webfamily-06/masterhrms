# MasterHRMS Calendar P1 — Stage B Risk & Regression Report

**Date:** 2026-12-16  
**Scope:** Non-regression proof for P0, Stage A, Mail modules, API backward compatibility, and performance characteristics.

---

## 1. Regression Matrix

| Suite / Area | Verification Proof | Result |
|---|---|---|
| **P0 Calendar Security & Billing Boundary** | `calendar-p0.test.ts` executed post-final Stage B edits | **17/17 PASS** (zero weakening of explicit DENY, private event, personal Todo, manager scope, booking secrets, or add-on separation). |
| **Stage A DST Recurrence, Exceptions & ICS Export** | `calendar-p1-stage-a.test.ts` executed post-final Stage B edits + `DEFAULT_CALENDAR_TIMEZONE = "UTC"` reconciliation | **13/13 PASS** (`Asia/Kolkata`, `UTC`, `America/New_York` Spring-Forward/Fall-Back, `America/Los_Angeles`, leap-year monthly/yearly boundaries, ICS `VALUE=DATE`, booking defaults). |
| **Stage B Feeds, Single-Event API, Security & Sync** | `calendar-p1-stage-b-{feeds,api,security,sync}.test.ts` executed sequentially | **8/8 test blocks PASS** (covering Test Matrices A, B, C, and D). |
| **Mail & Pre-Existing Modules** | `microsoft-graph-mail`, `mail-credential-crypto`, `gmail-tls-mail`, `mail-module-features`, `icloud-mail-publish`, `mail-oauth`, `mailbox-enterprise` | **46/46 PASS** (`0` regressions). |
| **Server TypeScript & Production Artifact** | `npx tsc --noEmit` + `npx tsc` (`SERVER_DIST_OK`) | **Exit 0 (`0` errors, `server/dist` up to date)**. |

---

## 2. Performance & Query Profile Analysis

- **Share Recipient N+1 Elimination:** `GET /api/calendar/events` collects unique `recipientId` values across all returned `CalendarEvent` masters and exceptions, issuing **1** tenant-scoped `prisma.user.findMany` query (with optional `employee.findMany` fallback only for unresolved IDs) via `batchLoadTenantRecipientProfiles`.
- **Single Employee Lookup:** Consolidated redundant `employee.findFirst` lookups in `GET /api/calendar/events` into **1** parallelized lookup (`{ id, departmentId, managerId, branchId }`) shared across WorkspaceTodos, LeaveRequests, and Holiday branch filtering.
- **Query Bounds & Ceiling:**
  - `validateCalendarDateWindow` enforces a **730-day** maximum feed range (`400 DATE_RANGE_TOO_LARGE`).
  - Prior-month active recurring masters query uses `take: 250`.
  - Holiday query uses `take: 200`.
  - Series expansion respects `CalendarRecurrenceService` bounds (no unbounded infinite `RRULE` loops).

---

## 3. Residual Risks & Mitigations

| Risk | Mitigation in Place | Future Stage Handling |
|---|---|---|
| Legacy mock tests omitting `broadcastToUser` from `../socket` mocks | `emitCalendarRealtime` wraps emission in `try/catch` and warns without failing synced transactions (`calendar-p0.test.ts` passes `17/17`). | Optionally expand P0 socket mock in P1 final cleanup if desired (non-blocking). |
| Mocked DB unit/integration suite vs live PostgreSQL | All routes, Prisma filters, `$transaction` calls, and response payloads executed against Express routers and realistic Prisma mocks without schema changes. | End-to-end PostgreSQL integration/E2E verification planned in Stage F / Staging verification. |
| Web/Mobile UI not yet updated to consume enriched fields & `GET /api/calendar/events/:id` | All new response fields (`recipientName`, `masterEventId`, `tenantTimezone`) and `GET /api/calendar/events/:id` are strictly additive; existing consumers continue operating without breaking changes. | Stage D (Web CMS) & Stage E (Mobile App). |
