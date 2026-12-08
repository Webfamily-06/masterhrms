# Phase 7, Plan 7.2 Summary — 7B Education Vertical Engine (School/Institute, Timetable Clash Guard, Exams/GPA, Scholarships & Library)

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/7/02-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed; `server/src/index.ts` untouched — mounting owned by Wave 2 Plan 7.4)

## Files Created

1. **`server/src/services/verticals/education-vertical.service.ts`** *(created)*
   - **Academic Structure & HRMS-Bound Faculty (`createClassRoom`, `listClassRooms`, `registerFaculty`, `listFaculty`):**
     - Creates capacity-tracked classrooms (`capacity`, dynamically synced `enrolledCount` and `availableSeats`, `homeroomEmployeeId`).
     - Anchors faculty records directly to Master HRMS `employeeId` with duplicate-registration protection (`HTTP 409 FACULTY_ALREADY_REGISTERED`) and zero shadow HR tables.
   - **5-Step Admissions -> Students, FERPA Health Vault, Cohort Promotion & Alumni Graduation (`submitAdmission`, `listAdmissions`, `approveAndEnrollAdmission`, `listStudents`, `getStudentHealthNotes`, `promoteAcademicCohort`, `listAlumni`):**
     - Generates sequential `ADM-YYYY-XXXX` admission numbers and encrypts sensitive `healthNotes` + `bloodGroup` via `CredentialVaultService.encryptJson` bound to `${tenantId}:education_student_health:${admissionNumber}` AAD. Plaintext health data is never persisted or leaked on list/read APIs (`healthNotesMasked: "[ENCRYPTED_FERPA_RECORD]"`).
     - Approves & enrolls applicants into sequential `STU-YYYY-XXXX` Student records while enforcing class capacity caps (`HTTP 409 CLASS_CAPACITY_FULL`) and idempotent enrollment (`HTTP 409 ADMISSION_ALREADY_APPROVED`).
     - Supports bulk academic year-end cohort promotion (`toClassId`, verifying target class capacity with `409 CLASS_CAPACITY_FULL` and appending `promotionHistory`) and Alumni graduation (`graduateToAlumni: true`, transitioning students to `status: "graduate"` and creating Alumni registry records).
   - **Clash-Free Class & Teacher Timetable (`schedulePeriod`, `listTimetable`, `getTeacherWorkload`):**
     - Validates Mon–Sat schedules (`dayOfWeek: 1..6`) and strict 24-hour `HH:mm` intervals (`endTime > startTime`), allowing adjacent back-to-back slots while blocking ANY half-open interval overlap across `teacherEmployeeId`, `roomNumber` (case-insensitive normalized), OR `classId` with `HTTP 409 TIMETABLE_CLASH` (reporting `conflictReason`: `"teacher_busy" | "room_busy" | "class_busy"` and `conflictReasons`).
     - Projects weekly faculty instructional load (`periodCount`, `totalMinutes`, `Decimal.js` `totalHours`, `uniqueClassIds`, `uniqueSubjects`, `dailyBreakdown`).
   - **Exams, Credit-Weighted 4.0-Scale GPA Report Cards & Scholarships/Tuition (`recordExamScore`, `listExamScores`, `generateReportCard`, `grantScholarship`, `listScholarships`, `calculateNetTuition`):**
     - Computes exact `Decimal.js` credit-weighted percentage and 4.0-scale GPA, letter grades (`A+`..`F`), and academic standing (`Honors` >= 3.50, `Pass` >= 2.00, `Probation` < 2.00).
     - Grants `percentage` or `fixed` scholarships and computes exact `Decimal.js` net tuition (`gross - scholarshipWaiver - siblingDiscount`, clamped `>= 0.00` with `clampedToZero` indicator).
   - **Campus Library Circulation (`addLibraryBook`, `listLibraryBooks`, `checkoutBook`, `returnBook`, `listLibraryLoans`) & Overview (`getOverview`):**
     - Prevents duplicate ISBN entries (`409 DUPLICATE_ISBN`), blocks checkout when `availableCopies <= 0` (`HTTP 409 NO_COPIES_AVAILABLE`), increments `availableCopies` on return, blocks double returns (`409 LOAN_ALREADY_RETURNED`), and computes exact `Decimal.js` overdue daily fines (`Math.ceil(overdueMs / 86400000) * dailyFineRate`).
   - **Dual Store Persistence (`PrismaEducationStore` + `InMemoryEducationStore`):**
     - Persists per-tenant records via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_education"`) plus an injectable `InMemoryEducationStore` for deterministic DB-free Vitest tests.

2. **`server/src/routes/verticals-education.routes.ts`** *(created)*
   - Exports `verticalsEducationRouter` guarded on every endpoint by `requireAuth` and `resolveTenantContext`:
     - `GET /overview`
     - `GET /classes`, `POST /classes`, `POST /classes/promote`
     - `GET /faculty`, `POST /faculty`
     - `GET /admissions`, `POST /admissions`, `POST /admissions/:id/enroll`
     - `GET /students`, `GET /students/:id/health-notes`, `GET /alumni`
     - `GET /timetable`, `POST /timetable/periods`, `GET /timetable/teacher/:employeeId`
     - `GET /exams/scores`, `POST /exams/scores`, `GET /students/:id/report-card`
     - `GET /scholarships`, `POST /scholarships`, `POST /fees/calculate`
     - `GET /library/books`, `POST /library/books`, `GET /library/loans`, `POST /library/checkout`, `POST /library/loans/:id/return`

3. **`server/src/services/__tests__/vertical-education.test.ts`** *(created)*
   - **8** Vitest unit & Express HTTP integration tests covering:
     - Admissions -> Students (`ADM-YYYY-XXXX` / `STU-YYYY-XXXX`), `409 CLASS_CAPACITY_FULL` guard, AES-256-GCM FERPA health note encryption & cross-tenant AAD failure, cohort promotion (including undersized target `409`), and Alumni graduation
     - Timetable clash detection (`409 TIMETABLE_CLASH` for `teacher_busy`, `room_busy` case-insensitive, and `class_busy`), adjacent-slot allowance, Saturday support, invalid day/time rejection, and weekly faculty hours projection
     - `Decimal.js` credit-weighted percentage, 4.0-scale GPA, standing (`Honors` / `Probation`), and percentage + fixed scholarship + sibling discount net tuition calculation (including `>= 0.00` clamping)
     - Library `409 NO_COPIES_AVAILABLE` copy lock, `Decimal.js` overdue daily fine calculation on late return, on-time `0.00` fine, and double-return `409`
     - Cross-tenant isolation and `PrismaEducationStore` `Setting` (`group: "vertical_education"`) persistence with zero plaintext health leaks
     - Express HTTP integration verifying `401` unauthenticated rejection across routes, `409` class capacity full, `409` timetable clash, `200` GPA report card, `200` net tuition, `409` library availability lock, `200` library overdue fine return, alumni graduation, and overview KPIs

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/vertical-education.test.ts` | **PASS — 1 test file, 8 / 8 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Class Timetable scheduler detects teacher, room, AND class time-slot overlaps (Mon–Sat) and rejects double-bookings with HTTP `409 TIMETABLE_CLASH` while projecting weekly faculty hours
- [x] 5-Step Student Admissions convert approved applicants to enrolled Students (`STU-YYYY-XXXX`) while enforcing class capacity caps (`HTTP 409 CLASS_CAPACITY_FULL`), encrypting health notes via `CredentialVaultService`, and supporting cohort promotion & Alumni graduation
- [x] Exam Report Card & GPA engine computes `Decimal.js` credit-weighted percentages/GPA (4.0 scale) and Fee/Scholarship engine calculates exact net tuition after scholarship and sibling waivers (clamped `>= 0.00`)
- [x] Campus Library circulation prevents over-borrowing (`HTTP 409 NO_COPIES_AVAILABLE`) and computes `Decimal.js` overdue daily fines on late returns
