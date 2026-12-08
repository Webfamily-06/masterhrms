# Phase 2, Plan 2.1 Summary — Talent Acquisition Public Tracking Portal, Deduplication & Internal Job Mobility

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/2/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/job-board.service.ts`**
   - **Exports:** `JobBoardService`, `DuplicateApplicationError`, `JobBoardError`, `generateTrackingId`, `checkDuplicateApplication`, `trackApplicationByCode`, `listInternalOpenings`, `submitInternalApplication`, `validateDepartmentHeadcountBudget`, `buildOfferBuddyOnboardingHandoff` (plus full TypeScript response interfaces).
   - **Deterministic Tracking IDs:** `generateTrackingId(candidateId, createdAt?)` produces deterministic `TRK-YYYY-XXXXXX` codes using SHA-256 + Base36 encoding over `candidateId` and the UTC year of `createdAt` — requiring zero destructive DB migrations.
   - **Duplicate Application Detection:** `checkDuplicateApplication(tenantId, jobPostingId, email)` checks active applications by normalized lowercase email + `jobPostingId` + `tenantId` (ignoring withdrawn/cancelled rows). `submitApplication` throws `DuplicateApplicationError` (HTTP `409`, code `DUPLICATE_APPLICATION`) with the existing `trackingId` instead of creating duplicate candidate rows, and returns `{ ...candidate, trackingId }` on creation.
   - **Zero-Leak Public Tracking Portal:** `trackApplicationByCode(tenantId, trackingId, email?)` enforces strict `tenantId` isolation (and optional case-insensitive email verification) and returns strictly allowlisted public fields (`trackingId`, `candidateFirstName`, `jobTitle`, `jobLocation`, `employmentType`, `currentStage`, `statusLabel`, `submittedAt`, `lastUpdatedAt`, ordered 5-stage `timelineSteps` [`Application Submitted`, `Screening`, `Interview`, `Offer`, `Hired`], `upcomingInterview`, `scheduledInterviews`) — strictly omitting raw DB IDs, internal `interviewerNotes`, `rating`, `expectedSalary`, `currentCtc`, `rejectionReason`, interview `feedback`/`notes`/`criteriaRatingsJson`/`recommendation`/`meetingLink`, and applicant PII.
   - **Internal Job Mobility:** `listInternalOpenings(tenantId, employeeId?, filters?)` and `submitInternalApplication(tenantId, jobPostingId, userId, options?)` resolve the authenticated user's verified HRM `Employee` record (`firstName`, `lastName`, `email`, `phone`, `department`, `designation`, `branch`), enrich openings with `alreadyApplied` / `applicationTrackingId` / `isSameDepartment`, tag applications as `internal_mobility` (with optional `CandidateSource` linkage), and enforce duplicate prevention + active employee eligibility.
   - **Recruiter Controls:** Added tenant-scoped `validateDepartmentHeadcountBudget` (validating active headcount, open requisitions, and `WorkforcePosition` sanctioned headcount & hiring budget caps) and `buildOfferBuddyOnboardingHandoff` (assembling offer + tenant-verified buddy + HR owner + joining date onboarding handoff metadata).
   - **Backward Compatibility:** Preserved 100% of existing `JobBoardService` static method signatures (`listPublishedJobs`, `getJobDetails`, `submitApplication`, `updateCandidateStage`, `listApplications`).

2. **`server/src/routes/job-board.routes.ts`**
   - Upgraded `POST /api/job-board/public/:tenantId/apply/:jobPostingId` to map `DuplicateApplicationError` to HTTP `409` (`{ error, code, trackingId }`) and return `{ application, trackingId }` on `201`.
   - Added `GET /api/job-board/public/:tenantId/track/:trackingId` (with optional `?email=` verification, returning `404` when not found or cross-tenant).
   - Added authenticated (`requireAuth, resolveTenantContext`) routes:
     - `GET /api/job-board/internal/openings`
     - `POST /api/job-board/internal/apply/:jobPostingId`
     - `GET /api/job-board/headcount-budget/:departmentId`
     - `POST /api/job-board/candidates/:candidateId/onboarding-handoff`
   - Preserved existing `GET /public/:tenantId` and `PUT /candidates/:candidateId/stage`.

3. **`server/src/services/__tests__/recruitment-mobility.test.ts`**
   - Added 9 mocked-Prisma Vitest unit & Express HTTP route integration tests covering deterministic `TRK-YYYY-XXXXXX` generation, duplicate email/jobPosting HTTP 409 enforcement, strict zero-leak redaction & cross-tenant fail-closed isolation on public tracking, authenticated HRM employee auto-population & deduplication on internal mobility, department headcount/budget validation, buddy onboarding handoff metadata, and backward compatibility.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/recruitment-mobility.test.ts` | **PASS — 1 test file, 9 / 9 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Public job applications detect normalized email/`jobPostingId` duplicates (HTTP 409) and return deterministic Tracking IDs (`TRK-YYYY-XXXXXX`)
- [x] `GET /api/job-board/public/:tenantId/track/:trackingId` returns transparent 5-step stage timeline and scheduled interview slots with zero internal notes, ratings, salary, feedback, PII, or raw DB ID leaks
- [x] Authenticated employees can browse `GET /api/job-board/internal/openings` and apply in one click via `POST /api/job-board/internal/apply/:jobPostingId` with auto-populated HRM Employee details tagged `internal_mobility`
- [x] Recruiters can validate department headcount/compensation budget (`GET /headcount-budget/:departmentId`) and assemble offer-to-employee buddy onboarding handoff metadata (`POST /candidates/:candidateId/onboarding-handoff`)
