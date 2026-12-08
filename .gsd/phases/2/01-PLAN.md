---
phase: 2
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/job-board.service.ts
  - server/src/routes/job-board.routes.ts
  - server/src/services/__tests__/recruitment-mobility.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Public job applications automatically detect duplicates by email/jobPostingId and return a deterministic Tracking ID (TRK-YYYY-XXXXXX)"
    - "External candidates can query GET /api/job-board/public/:tenantId/track/:trackingId to view transparent stage timeline and scheduled interview slots without leaking internal ratings or recruiter notes"
    - "Logged-in employees can browse internal job openings (GET /api/job-board/internal/openings) and apply in one click (POST /api/job-board/internal/apply/:jobPostingId) with auto-populated HRM Employee details"
    - "Recruiters can validate department headcount budget and trigger offer-to-employee buddy onboarding handoff metadata"
  artifacts:
    - "server/src/services/job-board.service.ts exports generateTrackingId, trackApplicationByCode, listInternalOpenings, submitInternalApplication, and checkDuplicateApplication"
    - "server/src/routes/job-board.routes.ts exposes public track endpoint and authenticated internal mobility endpoints"
    - "server/src/services/__tests__/recruitment-mobility.test.ts passes under vitest"
  key_links:
    - "job-board.routes.ts wires /public/:tenantId/track/:trackingId and /internal/* directly to JobBoardService"
    - "job-board.service.ts resolves logged-in Employee profile from Prisma employee table for internal applications"
---

# Plan 2.1: Talent Acquisition Public Tracking Portal, Deduplication & Internal Job Mobility

<objective>
Upgrade Master HRMS's Recruitment & Job Board engine (`job-board.service.ts` + `job-board.routes.ts`) to close all key gaps identified in WorkDo's `Recruitment` and `Job Search` add-ons: unique Candidate Tracking IDs, duplicate-application detection, a zero-leak public Candidate Tracking Portal, and a one-click Internal Job Mobility portal bound to live HRM Employee profiles.

Purpose: Deliver a complete external + internal talent acquisition experience without duplicating employee data.
Output: Upgraded `job-board.service.ts`, expanded `job-board.routes.ts`, and passing Vitest unit/route tests.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/job-board.service.ts
- server/src/routes/job-board.routes.ts
- docs/workdo-dash-saas-research/addons/hr/recruitment-dash-saas-add-on/Addon_Documentation.md
- docs/workdo-dash-saas-research/addons/hr/job-search-dash-saas-add-on/Addon_Name.md
</context>

<tasks>

<task type="auto">
  <name>Upgrade JobBoardService with Tracking IDs, deduplication, public timeline lookup, and internal employee mobility</name>
  <files>server/src/services/job-board.service.ts</files>
  <action>
    Read `server/src/services/job-board.service.ts` completely first, then extend it cleanly (preserving all existing exported method signatures!):
    1. Add `generateTrackingId(candidateId, createdAt?)` producing deterministic human-readable codes `TRK-YYYY-XXXXXX` (stable hash/prefix derived from candidate ID so it requires ZERO destructive DB migration!).
    2. Upgrade `submitApplication` to check for an existing active application with the same normalized lowercase `email` + `jobPostingId` + `tenantId` — returning a structured `DuplicateApplicationError` (status 409) with the existing `trackingId` instead of creating duplicate candidate rows.
    3. Add `trackApplicationByCode(tenantId, trackingId, email?)` that locates the candidate safely within `tenantId` and returns ONLY sanitized public fields (`trackingId`, `candidateFirstName`, `jobTitle`, `currentStage`, ordered `timelineSteps` [`Application Submitted`, `Screening`, `Interview`, `Offer`, `Hired`], and upcoming interview date/format if present) — strictly omitting internal `notes`, salary expectations, or interviewer feedback scores.
    4. Add `listInternalOpenings(tenantId, employeeId)` and `submitInternalApplication(tenantId, jobPostingId, userId, { coverNote? })` that pulls the employee's verified `Employee` record (`firstName`, `lastName`, `email`, `phone`, `department`, `designation`), tags the application source as `internal_mobility`, and prevents duplicate applications.
    AVOID: Exposing raw database IDs, internal recruiter notes, or cross-tenant candidate records on the unauthenticated `/public/:tenantId/track/:trackingId` endpoint.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>JobBoardService compiles cleanly with full tracking, deduplication, and internal mobility capabilities.</done>
</task>

<task type="auto">
  <name>Wire public tracking & internal mobility endpoints and add Vitest verification tests</name>
  <files>server/src/routes/job-board.routes.ts, server/src/services/__tests__/recruitment-mobility.test.ts</files>
  <action>
    1. In `server/src/routes/job-board.routes.ts`:
       - Map `DuplicateApplicationError` on `POST /public/:tenantId/apply/:jobPostingId` to HTTP 409 with `{ error, trackingId }`.
       - Add `GET /public/:tenantId/track/:trackingId` (optional `?email=` verification query) returning sanitized stage timeline (404 when not found).
       - Under authenticated routes (`requireAuth, resolveTenantContext`), add `GET /internal/openings` and `POST /internal/apply/:jobPostingId`.
    2. Write `server/src/services/__tests__/recruitment-mobility.test.ts` testing: deterministic `TRK-YYYY-XXXXXX` formatting, duplicate detection returning 409 + existing trackingId, public timeline redaction (verifying internal notes/ratings are NEVER present in JSON response), and internal mobility employee auto-population + tenant scoping.
    AVOID: Requiring a live database connection inside unit tests (mock Prisma cleanly while keeping full type fidelity).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/recruitment-mobility.test.ts && npm run typecheck:server</verify>
  <done>All recruitment & mobility Vitest tests pass and `typecheck:server` exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/recruitment-mobility.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Public tracking response contains zero internal recruiter notes or feedback scores
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
