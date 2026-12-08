---
phase: 2
plan: 4
wave: 2
depends_on: ["01"]
files_modified:
  - server/src/services/lms.service.ts
  - server/src/routes/lms.routes.ts
  - server/src/services/__tests__/lms-exam-bridge.test.ts
  - CMS/src/app/(workspace)/training/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "LmsService provides a complete Exam/Quiz assessment builder, server-side auto-grading with retry limits, pass/fail gating, and verifiable cryptographic Digital Certificate issuance"
    - "LmsService exposes GET /dashboard metrics (courses, enrollments, completion rate, exam pass rate, certificates issued) bridging ILT Training and Self-Paced LMS"
    - "CMS/src/app/(workspace)/training/page.tsx integrates a live LMS Courses, Assessments & Certificates tab strictly adhering to AGENTS.md Root UI standard"
  artifacts:
    - "server/src/services/lms.service.ts exports saveCourseAssessment, submitExamAttempt, verifyCertificateCode, and getLmsDashboardMetrics"
    - "server/src/routes/lms.routes.ts exposes /dashboard, /courses/:courseId/assessment, /enrollments/:enrollmentId/submit-exam, and /certificates/verify/:code"
    - "server/src/services/__tests__/lms-exam-bridge.test.ts passes under vitest"
    - "CMS/src/app/(workspace)/training/page.tsx wires LMS dashboard & course assessment flows cleanly"
  key_links:
    - "lms.routes.ts wires all new exam and verification endpoints to LmsService"
    - "training/page.tsx fetches /lms/dashboard via safe unwrap res?.data || res || {}"
---

# Plan 2.4: Corporate Learning Bridge (Training ILT ↔ LMS ↔ Exam Auto-Grading ↔ Verifiable Certificates)

<objective>
Unify WorkDo's separate `Training`, `LMS`, `Exam`, and `Digital Certificate` add-ons into Master HRMS's single Corporate Learning & LMS Suite by adding structured Course Assessments, server-side auto-grading with retry enforcement, cryptographic verifiable certificate codes, unified LMS telemetry, and a clean LMS tab inside `/training`.

Purpose: Eliminate disconnected ILT training vs self-paced LMS silos and prevent client-side score spoofing on course exams.
Output: Upgraded `lms.service.ts`, expanded `lms.routes.ts`, Vitest test suite, and LMS bridge panel in `/training`.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- AGENTS.md
- server/src/services/lms.service.ts
- server/src/routes/lms.routes.ts
- CMS/src/app/(workspace)/training/page.tsx
- docs/workdo-dash-saas-research/addons/hr/lms-dash-saas-add-on/Addon_Documentation.md
- docs/workdo-dash-saas-research/addons/hr/exam-dash-saas-add-on/Addon_Name.md
</context>

<tasks>

<task type="auto">
  <name>Implement server-side Exam auto-grading, retry gating, verifiable certificates & LMS dashboard metrics in LmsService</name>
  <files>server/src/services/lms.service.ts, server/src/services/__tests__/lms-exam-bridge.test.ts</files>
  <action>
    Read the full `server/src/services/lms.service.ts` first, then extend it cleanly (preserving `createCourse`, `enrollEmployee`, `updateProgress`, `getCertificate`):
    1. Add `saveCourseAssessment(tenantId, courseId, { questions, maxAttempts = 3, passingScoreOverride? })`: persists question bank (`id`, `prompt`, `options[]`, `correctIndex`, `points`) in tenant-scoped Prisma `setting` storage (group `lms_assessments`, zero destructive migrations) and validates every question has valid `correctIndex`.
    2. Add `submitExamAttempt(tenantId, enrollmentId, answers: Record<string, number>)`: enforces `attemptCount < maxAttempts` (HTTP 429/400 once exhausted), grades answers strictly server-side (never trusting a client-supplied score!), computes `scorePercent` and `passed = scorePercent >= passingScore`, updates `CourseEnrollment` (`progressPercent: passed ? 100 : enrollment.progressPercent`, `status: passed ? "completed" : "in_progress"`), and upon passing issues an HMAC-signed verifiable certificate code (`MH-CERT-YYYY-<8hex>-<sig8>`) stored with `issuedAt`.
    3. Add `verifyCertificateCode(tenantId, code)` validating the HMAC signature + enrollment record, and `getLmsDashboardMetrics(tenantId)` returning `{ totalCourses, publishedCourses, totalEnrollments, completedEnrollments, completionRate, certificatesIssued, averageScore }`.
    4. Write `server/src/services/__tests__/lms-exam-bridge.test.ts` testing server-side grading accuracy, retry limit enforcement, certificate signature verification (valid vs forged code), and dashboard aggregation math.
    AVOID: Returning `correctIndex` in student-facing assessment fetch responses (strip answer keys unless requester is admin/instructor!).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/lms-exam-bridge.test.ts && npm run typecheck:server</verify>
  <done>All LMS exam & certificate tests pass and TypeScript check exits 0.</done>
</task>

<task type="auto">
  <name>Mount new LMS exam/dashboard routes and add LMS & Certificates tab to /training UI</name>
  <files>server/src/routes/lms.routes.ts, CMS/src/app/(workspace)/training/page.tsx</files>
  <action>
    1. In `server/src/routes/lms.routes.ts` (verify its exact mount path in `server/src/index.ts` first!), add:
       - `GET /dashboard`
       - `GET /courses` (tenant course catalog with enrollment counts)
       - `GET /courses/:courseId/assessment` (strips `correctIndex` for non-admin learners!)
       - `PUT /courses/:courseId/assessment` (admin/HR gated)
       - `POST /enrollments/:enrollmentId/submit-exam`
       - `GET /certificates/verify/:code`
    2. Inspect `CMS/src/app/(workspace)/training/page.tsx` and add a lightweight, clean **LMS & Certifications** section/tab (preserving 100% of existing ILT Training Sessions, Trainers, and Types tabs!) wired to `/lms/dashboard` and `/lms/courses` + certificate code verifier modal, strictly conforming to `AGENTS.md` (`@/components/ui/*`, Phosphor/Lucide icons, zero raw emojis, safe unwraps `res?.data || res || {}`).
    AVOID: Breaking any existing ILT training endpoints or bloating `training/page.tsx` with raw HTML tables instead of `@/components/ui/*`.
  </action>
  <verify>npm run typecheck:server && npm run cms:typecheck</verify>
  <done>Both server and CMS typechecks pass with 0 errors and LMS bridge UI is wired cleanly.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/lms-exam-bridge.test.ts` passes
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` pass
- [ ] Forged certificate codes are rejected and learner assessment payloads never expose `correctIndex`
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
