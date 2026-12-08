---
phase: 7
plan: 2
wave: 1
depends_on: []
files_modified:
  - server/src/services/verticals/education-vertical.service.ts
  - server/src/routes/verticals-education.routes.ts
  - server/src/services/__tests__/vertical-education.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Class Timetable scheduler detects teacher AND classroom time-slot overlaps (Monday-Saturday) and rejects double-bookings with HTTP 409 TIMETABLE_CLASH while projecting weekly faculty hours"
    - "5-Step Student Admissions convert approved applicants to enrolled Students (STU-YYYY-XXXX) while enforcing class capacity caps (HTTP 409 CLASS_CAPACITY_FULL) and supporting academic year-end cohort promotion & Alumni graduation"
    - "Exam Report Card & GPA engine computes Decimal.js weighted percentages/GPA (4.0 scale) and Fee/Scholarship engine calculates net tuition after scholarship and sibling waivers"
    - "Campus Library circulation prevents over-borrowing (HTTP 409 NO_COPIES_AVAILABLE) and computes Decimal.js overdue daily fines on late returns"
  artifacts:
    - "server/src/services/verticals/education-vertical.service.ts exists and exports EducationVerticalService"
    - "server/src/routes/verticals-education.routes.ts exists and exports verticalsEducationRouter"
    - "server/src/services/__tests__/vertical-education.test.ts passes under vitest"
  key_links:
    - "education-vertical.service.ts uses Decimal from decimal.js and CredentialVaultService from ../security/credential-vault.service for sensitive student health notes"
    - "verticals-education.routes.ts enforces requireAuth and resolveTenantContext on every endpoint"
---

# Plan 7.2: 7B Education Vertical Engine (School/Institute, Timetable Clash Guard, Exams/GPA, Scholarships & Library)

<objective>
Consolidate WorkDo's Education verticals (`School / Institute Management`, `Exam`, `Scholarship`, `Library Management`) into one HRMS-anchored Education ERP engine where faculty bind directly to Master HRMS Employee IDs, class timetables enforce teacher & room clash detection, exams calculate exact GPA/report cards, scholarships compute net fee invoices, and library circulation tracks overdue fines.

Purpose: Deliver Phase 7B Education backend services, REST routes, and empirical unit & Express integration tests.
Output: `EducationVerticalService`, `verticals-education.routes.ts`, and passing Vitest suite (`vertical-education.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- docs/workdo-dash-saas-research/addons/industrial-solutions/school-institute-management-dash-saas-add-on/Addon_Name.md
- server/src/services/security/credential-vault.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build EducationVerticalService (Admissions/Classes/Cohort Promotion, Timetable Clash Guard, Exams/GPA, Scholarships, Library)</name>
  <files>server/src/services/verticals/education-vertical.service.ts, server/src/services/__tests__/vertical-education.test.ts</files>
  <action>
    1. Create `server/src/services/verticals/education-vertical.service.ts` using `Decimal` from `decimal.js` and `CredentialVaultService`:
       - **Academic Structure & Faculty (HRMS-bound)**: `createClassRoom(tenantId, { name, gradeLevel, section, roomNumber, capacity, homeroomEmployeeId? })`, `registerFaculty(tenantId, { employeeId, name, department, subjects[] })`.
       - **Admissions -> Enrolled Students & Cohort Promotion**:
         - `submitAdmission(tenantId, { studentName, guardianName, guardianEmail, targetClassId, branchName?, healthNotes? })`: generates `ADM-YYYY-XXXX`, encrypts optional `healthNotes` via `CredentialVaultService.encryptJson` (FERPA/GDPR protection).
         - `approveAndEnrollAdmission(tenantId, admissionId)`: checks target class capacity (`enrolledCount >= capacity` -> throws HTTP `409 CLASS_CAPACITY_FULL`), generates sequential `STU-YYYY-XXXX`, marks admission `approved`, and creates active Student record.
         - `promoteAcademicCohort(tenantId, { fromClassId, toClassId?, graduateToAlumni?: boolean })`: promotes active students in bulk into `toClassId` (verifying capacity) or transitions final-year students to `status: "graduate"` in the Alumni registry.
       - **Clash-Free Class & Teacher Timetable**:
         - `schedulePeriod(tenantId, { classId, roomNumber, teacherEmployeeId, subjectName, dayOfWeek: 1..6, startTime: "HH:mm", endTime: "HH:mm" })`: checks existing periods on the same `dayOfWeek` for ANY time interval overlap on `teacherEmployeeId`, `roomNumber`, OR `classId` — rejecting conflicts with HTTP `409 TIMETABLE_CLASH` (specifying conflict reason: `teacher_busy`, `room_busy`, or `class_busy`).
         - `getTeacherWorkload(tenantId, teacherEmployeeId)`: returns total weekly instructional minutes/hours and period count.
       - **Exams, Report Cards & Scholarships**:
         - `recordExamScore(tenantId, { studentId, termName, subjectName, score, maxScore, creditHours })` & `generateReportCard(tenantId, studentId, termName)`: computes credit-weighted percentage and 4.0-scale GPA using `Decimal.js`, letter grade (`A+`..`F`), and standing (`Honors`, `Pass`, `Probation`).
         - `grantScholarship(tenantId, { studentId, name, waiverType: "percentage" | "fixed", waiverValue, academicYear })` & `calculateNetTuition(tenantId, { studentId, grossFee, siblingDiscountPercent? })`: computes exact `Decimal.js` net tuition (`gross - scholarshipWaiver - siblingDiscount`, clamped `>= 0.00`).
       - **Campus Library Circulation**:
         - `addLibraryBook(tenantId, { isbn, title, author, totalCopies, dailyFineRate })`, `checkoutBook(tenantId, { bookId, borrowerId, borrowerName, dueDate })` (throws HTTP `409 NO_COPIES_AVAILABLE` when `availableCopies <= 0`), `returnBook(tenantId, loanId, { returnedAt })` (increments `availableCopies` and calculates `Decimal.js` overdue fine when `returnedAt > dueDate`).
       - Persist cleanly per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_education"`) + injectable `InMemoryEducationStore`.
    2. Create `server/src/services/__tests__/vertical-education.test.ts` testing:
       - Class capacity guard (`409 CLASS_CAPACITY_FULL`), encrypted student health notes, and cohort promotion / alumni graduation.
       - Timetable clash detection (`409 TIMETABLE_CLASH` for teacher double-booking, room double-booking, and class overlap) + weekly hours projection.
       - Credit-weighted GPA report cards (`Decimal.js`) and scholarship + sibling net tuition math (floored at 0).
       - Library copy availability lock (`409`) and overdue daily fine calculation + cross-tenant isolation.
    AVOID: Allowing overlapping timetable periods or mutating Prisma schema destructively.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-education.test.ts && npm run typecheck:server</verify>
  <done>All education vertical unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Build verticals-education.routes.ts and add Express HTTP integration tests</name>
  <files>server/src/routes/verticals-education.routes.ts, server/src/services/__tests__/vertical-education.test.ts</files>
  <action>
    1. Create `server/src/routes/verticals-education.routes.ts` guarded by `requireAuth, resolveTenantContext`:
       - `GET /overview`
       - `GET /classes`, `POST /classes`, `POST /classes/promote`
       - `GET /admissions`, `POST /admissions`, `POST /admissions/:id/enroll`
       - `GET /students`, `GET /alumni`
       - `GET /timetable`, `POST /timetable/periods`, `GET /timetable/teacher/:employeeId`
       - `POST /exams/scores`, `GET /students/:id/report-card`
       - `GET /scholarships`, `POST /scholarships`, `POST /fees/calculate`
       - `GET /library/books`, `POST /library/books`, `GET /library/loans`, `POST /library/checkout`, `POST /library/loans/:id/return`
    2. Add Express HTTP integration tests to `server/src/services/__tests__/vertical-education.test.ts` verifying 401 unauthenticated rejection, 409 timetable clash, 409 class capacity full, 200 GPA report card, and 200 library overdue fine return.
    AVOID: Modifying `server/src/index.ts` in Wave 1 (mounting is owned by Wave 2 Plan 7.4).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-education.test.ts && npm run typecheck:server</verify>
  <done>All education service & router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/vertical-education.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Timetable clashes, class capacity caps, GPA math, scholarship net fees, and library fines all verified
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
