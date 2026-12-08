# Plan 2.4 Summary — Corporate Learning Bridge (Training ILT ↔ LMS ↔ Exam Auto-Grading ↔ Verifiable Certificates)

**Status:** Completed & Verified  
**Mount Paths Verified (`server/src/index.ts:923-924`):** `/api/lms` and `/api/v1/lms`

---

## Files Modified (Exact Plan Scope)

1. **`server/src/services/lms.service.ts`**
   - Preserved all legacy `LmsService` methods (`createCourse`, `enrollEmployee`, `updateProgress`, `getCertificate`).
   - Added typed `LmsServiceError`, `LMS_ASSESSMENT_SETTING_GROUP` (`"lms_assessments"`), `signCertificateCode`, and both static `LmsService` methods & named exports:
     - `saveCourseAssessment(tenantId, courseId, config)` — validates question prompts, `>= 2` non-empty options, integer in-bounds `correctIndex`, positive `points`, `maxAttempts` (default `3`), and optional `passingScoreOverride`; persists tenant-scoped JSON in Prisma `Setting` (`scope: "TENANT"`, `group: "lms_assessments"`, `key: "lms_assessment:<courseId>"`).
     - `getCourseAssessment(tenantId, courseId, { includeAnswerKey })` — fail-closed default strips `correctIndex` completely unless explicitly authorized (`includeAnswerKey: true`).
     - `submitExamAttempt(tenantId, enrollmentId, answers, options)` — enforces `maxAttempts` (HTTP `429 MAX_ATTEMPTS_EXCEEDED`), prevents cross-learner enrollment IDOR (`403`), grades weighted questions strictly server-side (ignoring client score spoofing), appends attempt history to `CourseEnrollment.assessments`, updates `status`/`progressPercent`/`isPassed`, and issues HMAC-SHA256 signed certificate codes (`MH-CERT-YYYY-<8hex>-<sig8>`) on pass.
     - `verifyCertificateCode(tenantId, code)` — validates format, tenant-scoped completed enrollment lookup, and constant-time HMAC signature verification via `timingSafeEqualHex` (`server/src/lib/crypto-config.ts`).
     - `getLmsDashboardMetrics(tenantId)` — aggregates `totalCourses`, `publishedCourses`, `totalEnrollments`, `completedEnrollments`, `inProgressEnrollments`, `completionRate`, `examPassRate`, `certificatesIssued`, `averageScore`, and `configuredAssessments`.
     - `listCourses(tenantId, filters)` — lists tenant courses with enrollment counts and learner-safe assessment metadata.

2. **`server/src/routes/lms.routes.ts`**
   - Preserved all existing routes (`POST /courses`, `POST /courses/:courseId/enroll`, `POST /enrollments/:enrollmentId/progress`, `GET /enrollments/:enrollmentId/certificate`) with fail-closed tenant context resolution.
   - Added routes:
     - `GET /dashboard`
     - `GET /courses`
     - `GET /courses/:courseId/assessment` (strictly strips `correctIndex` for non-admin learners regardless of query params; supports `?mode=learner` preview for admins)
     - `PUT /courses/:courseId/assessment` (Admin/HR/Instructor RBAC gated via `isHrOrAdminUser` + instructor/trainer roles)
     - `POST /enrollments/:enrollmentId/submit-exam` (strictly reads only `req.body.answers`)
     - `GET /certificates/verify/:code` (returns `200` on valid HMAC verification; rejects malformed/tampered/unknown codes with `400`/`404` and `valid: false`)

3. **`server/src/services/__tests__/lms-exam-bridge.test.ts`**
   - 6 comprehensive Vitest tests covering assessment validation & persistence, RBAC enforcement on `PUT /assessment`, strict `correctIndex` redaction for learners, server-side weighted grading & score-spoofing immunity, IDOR blocking, `maxAttempts` HTTP `429` enforcement, HMAC certificate verification (valid, malformed, mutated signature, DB-tampered signature via `timingSafeEqualHex`, and cross-tenant isolation), dashboard metrics aggregation (including zero-enrollment tenants), and backward compatibility of legacy methods.

4. **`CMS/src/app/(workspace)/training/page.tsx`**
   - Upgraded page container to `AGENTS.md` Root UI standard (`max-w-7xl mx-auto`, `<PageHeader>`, `<StatCard>`, `<Alert>`, `<Card>`, `<Table>`, `<Dialog>`, Lucide vector icons, **zero raw emojis**, safe unwraps `res?.data || res || {}`).
   - Preserved 100% of existing ILT Training tabs (`Training List`, `Training Types`, `Trainers`, `Courses & LMS`, `Enrollments & Certs`, `Accounting & Analytics`) and modals.
   - Added **LMS & Certifications** tab wired directly to `/lms/dashboard` and `/lms/courses`, plus interactive **Assessment Builder** modal (Admin/HR/Instructor), **Server-Graded Exam Runner** modal (`?mode=learner` + `POST /lms/enrollments/:enrollmentId/submit-exam`), and **HMAC Certificate Verifier** modal (`GET /lms/certificates/verify/:code`).

---

## Verification Evidence

| Check | Command | Result |
| --- | --- | --- |
| Vitest LMS Bridge Suite | `npm --prefix server run test -- src/services/__tests__/lms-exam-bridge.test.ts` | **PASS** (6/6 passed, exit 0) |
| Server TypeScript Check | `npm run typecheck:server` | **PASS** (exit 0) |
| CMS TypeScript Check | `npm run cms:typecheck` | **PASS** (exit 0) |
| Raw Emoji Audit (`Extended_Pictographic`) | Node scan across all 4 modified files | **PASS** (0 raw emojis) |
