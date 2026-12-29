# 08 — CANDIDATE-TO-EMPLOYEE 25-STAGE ONBOARDING WORKFLOW AUDIT (PHASE 4)

## Candidate-to-Employee End-to-End Lifecycle Diagram

```mermaid
flowchart TD
    S1["1. Manpower Requisition (SCHEMA ONLY — No UI/API)"] -.-> S2["2. Job Posting (/hr/recruitment?tab=jobs — isApproved Bypassable)"]
    S2 --> S3["3. Candidate Application (Public Careers — Base64 Resume Truncation Bug)"]
    S3 --> S4["4. Screening & Assessments"]
    S4 --> S5["5. Interview Scheduling & Feedback (No Email Alerts)"]
    S5 --> S6["6. Offer Generation & Approval (IDOR: missing tenantId check on /offers/:id/approve!)"]
    S6 --> S7["7. Offer Release & Acceptance"]
    S7 --> S8["8a. Core CandidateOnboarding"]
    S7 --> S9["8b. Add-on PreboardingCase (fake uploaded:// URLs! Sandbox KYC/BGV)"]
    S8 --> S10["9. 3 Disconnected Conversion Paths (annualCtc -> Monthly Salary 12x Bug!)"]
    S9 --> S10
    S10 --> S11["10. Employee Created (managerId DROPPED · ProbationRecord NOT Auto-Created · Welcome Email Missing)"]
    S11 --> S12["11. Asset Allocation & LMS (Manual — Not Auto-Triggered on Conversion)"]
    S12 --> S13["12. Probation Tracking & Confirmation (In-App Only Notifications)"]
```

---

<!-- Generated from code-verified read-only audit of c:\Users\TSV Global Solutions\Documents\hrms on 2026-12-29 -->

# Phase 4 Audit Report: Candidate-to-Employee 25-Stage Onboarding Workflow (MasterHRMS)

> **Audit Scope & Mount Prefixes (`server/src/app.ts` L1–10 re-exporting `server/src/index.ts`)**
> - `hrEmailAutoTriggerMiddleware` mounted on `/api` (`index.ts` L898)
> - `/api/auth`, `/api/v1/auth` → `authRouter` (`index.ts` L902)
> - `/api/workspace` → `workspaceRouter` (`index.ts` L907)
> - `/api/hr/employees`, `/api/v1/hr/employees` → `hrEmployeesRouter` (L911, before `employeesRouter` fallback at L912)
> - `/api/employees`, `/api/v1/employees`, `/api/hr/employees`, `/api/v1/hr/employees` → `employeesRouter` (L912)
> - `/api/hr/preboarding`, `/api/v1/hr/preboarding` → `hrPreboardingRouter` (L946, gated by `requireAddon("preboarding-bgv")`)
> - `/api/public/preboarding`, `/api/v1/public/preboarding` → `publicPreboardingRouter` (L947)
> - `/api/assets`, `/api/addons/assets` → `assetsRouter` (L971–972, gated by `requireAddon("asset-management")`)
> - `/api/recruitment`, `/api/addons/recruitment` → `recruitmentRouter` (L1002–1003)
> - `/api/public/jobs` → `publicJobsRouter` (L1004)
> - `/api/training` → `trainingRouter` (L1007)
> - `/api/offboarding` → `offboardingRouter` (L1008)
> - `/api/promotions` → `promotionRouter` (`hrm-extensions.routes.ts`, L1051)
> - `/api/probation` → `probationRouter` (`hrm-extensions.routes.ts`, L1052)
> - `/api/lms`, `/api/v1/lms` → `lmsRouter` (L1079–1080)
> - `/api/v1` and `/api` → `platformFoundationRouter` (`index.ts` L1095–1096), mounting `/hr/organization`, `/hr/employees`, `/hr/recruitment`, `/me/recruitment`, `/hr/lifecycle`, `/me/lifecycle`, `/hr/training`, `/me/training`, `/hr/assets`, `/me/assets`, `/hr/documents`, `/me/documents`, `/hr/meetings`, `/me/meetings`.
> - **Router-level RBAC note:** `hrRecruitmentRouter.use(...)` (`hr-recruitment.routes.ts` L18–33) allows `hr_admin` / permissions `["hrm.recruitment.manage","recruitment.manage","ats.manage"]` AND roles `["recruiter","talent_acquisition","recruitment_manager","hiring_manager","manager"]` across **all** routes on `hrRecruitmentRouter` (including offer approval and candidate conversion!), plus self-service exceptions for `GET /interview-rounds`, `POST/DELETE /referrals`, `POST /interviews/:id/(scorecard|feedback)`, and `PUT /candidate-onboarding/:id/tasks/:taskId`.

---

## Executive Summary (Headline Structural Risks)
1. **3 Separate Candidate→Employee Conversion Endpoints** with conflicting field mapping, ID generation, payroll basis, gating, and side effects:
   - Legacy `POST /api/recruitment/candidates/:id/convert-to-employee` (`recruitment.routes.ts` L680–778)
   - Authoritative `POST /api/(v1/)hr/recruitment/candidates/:id/convert-to-employee` (`hr-recruitment.routes.ts` L1656 → `RecruitmentService.convertCandidateToEmployee`, `recruitment.service.ts` L470–745)
   - Add-on `POST /api/(v1/)hr/preboarding/cases/:id/convert-to-employee` (`preboarding-bgv.routes.ts` L450–675)
   - Plus 3 manual/direct employee creation paths: `POST /api/(v1/)hr/employees` (`hr-employees.routes.ts` L74 → `createEmployeeAtomic`), legacy `POST /api/employees` (`employees.routes.ts` L230), and `POST /api/workspace/users` (`workspace.routes.ts` L2150–2320 with `createEmployeeProfile: true`).
2. **2 Disconnected Preboarding/Onboarding Pipelines**: Core `CandidateOnboarding` + `CandidateOnboardingTask` (no public portal, no vendor BGV) vs Add-on `PreboardingCase` + `PreboardingDocument` + `CandidateVerificationCheck` (tokenized portal `/portal/preboarding/[token]`, sandbox KYC/BGV, fake file upload `"uploaded://..."`).
3. **12× Payroll Inflation Bug**: `RecruitmentService.convertCandidateToEmployee` maps `latestOffer.annualCtc` (annual) directly into `Employee.salary` (treated as monthly across `preboarding-bgv.routes.ts` L483, `quick-hire-drawer.tsx`, and `lifecycle.service.ts` L328), and skips creating `EmployeeSalaryAssignment`.
4. **Hardcoded / Undelivered Credentials**: `EmployeeService.createEmployeeAtomic` defaults password to `"Employee@123"` (`employee.service.ts` L328) and never emails it; `preboarding-bgv.routes.ts` L487–489 generates random `Welcome@<hex>` without returning or emailing it; legacy recruitment convert generates random 24-byte password without emailing it.
5. **Critical Missing Links**: `ManpowerRequisition`/`WorkforcePosition` have zero routes/UI; NO `Selection` stage; NO `Induction` module; `Employee.managerId` is NEVER populated by any conversion flow; `ProbationRecord` is NEVER auto-created on hire (`probationRecord.create` only exists at `hrm-extensions.routes.ts` L684); `JobPosting.isApproved` and `Offer` approval are bypassable via UI/API; `POST /hr/recruitment/offers/:id/approve` has a **tenant-isolation/IDOR bug**.

---

## PART A: 25-Stage Code-Verified Audit

### Stage 1: Job Requisition
- **Status:** `MISSING` (Requisition model) / `PARTIALLY IMPLEMENTED` (Job Posting approval)
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/recruitment/job-postings/page.tsx` (L1–418)
  - `CMS/src/app/(workspace)/hr/recruitment/job-postings/[id]/page.tsx` (L1–386)
  - `CMS/src/app/(workspace)/hr/recruitment/job-postings/_components/job-posting-wizard.tsx` (L1–1042, form state L150–178)
  - **No UI page** exists for `ManpowerRequisition` or `WorkforcePosition` (confirmed by recursive grep across `CMS/src`).
- **Backend:**
  - `POST /api/(v1/)hr/recruitment/job-postings` (`hr-recruitment.routes.ts` L1020) — supports `requiresApproval` → `status: "pending_approval"`
  - `POST /api/(v1/)hr/recruitment/job-postings/:id/approve` (`hr-recruitment.routes.ts` L1261)
  - `POST /api/(v1/)hr/recruitment/job-postings/:id/publish` (`hr-recruitment.routes.ts` L1296–1323)
  - Helpers exist but unused by any requisition CRUD: `validateDepartmentHeadcountBudget` (`job-board.service.ts` L819, reads `workforcePosition` at L856–910) and `evaluatePositionBudgetVariance` (`wave2-enterprise-engine.service.ts` L184).
  - **ZERO Express routes** exist for `ManpowerRequisition` or `WorkforcePosition` (confirmed by recursive grep across `server/src`: only referenced in `tenant-models.config.ts` L126–127 and `job-board.service.ts` L856–910).
- **Prisma Models & States:** `WorkforcePosition` (`schema.prisma` L9233–9258), `ManpowerRequisition` (L9260–9292), `JobPosting` (L1932–1980: `isApproved`, `approvedAt`, `approvedBy`, `headcountApproved`, `budgetMax`, `hiringManagerId`, `recruiterId`, `status`).
- **RBAC / Actors:** Router guard on `hrRecruitmentRouter` (`hr-recruitment.routes.ts` L18–33) allows HR Admin, Recruiter, Hiring Manager, and Manager to create/approve/publish postings.
- **Approval Gates:** Backend has `/job-postings/:id/approve`, **but bypassed** — `POST /job-postings/:id/publish` (`hr-recruitment.routes.ts` L1296–1311) does **NOT** verify `existing.isApproved`.
- **Handoff to Next Stage:** Manual. Wizard creates `JobPosting` directly.
- **Notifications:** `POST /job-postings/:id/publish` emits Outbox event `JOB_POSTING_PUBLISHED` (L1313–1318). **NO email or in-app notification** for requisition/posting approval request or approval granted.
- **Bugs / Gaps:** `JobPostingWizard` (`job-posting-wizard.tsx` L150–178) omits `requiresApproval`, `hiringManagerId`, `recruiterId`, `headcountApproved`, and `budgetMax`, and allows direct publishing (`status: "published"`), completely bypassing approval.

### Stage 2: Candidate Application
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:**
  - `CMS/src/app/careers/[id]/apply/page.tsx` (public career apply form)
  - `CMS/src/app/(workspace)/hr/recruitment/candidates/page.tsx` (manual HR create)
- **Backend:**
  - `POST /api/public/jobs/:jobId/apply` (`recruitment.routes.ts` L1033)
  - `POST /api/(v1/)hr/recruitment/candidates` (`hr-recruitment.routes.ts` L1422)
  - `POST /api/(v1/)me/recruitment/job-postings/:id/apply` (`me-recruitment.routes.ts`)
- **Prisma Models & States:** `JobCandidate` (`schema.prisma` L2287–2331, `resumeUrl` is `VarChar(500)` at L2294). Extended fields (`firstName`, `lastName`, `gender`, `dateOfBirth`, `address`, `city`, `state`, `zipCode`, `country`, `currentPosition`, `currentSalary`, `resumeFileName`, `coverLetterUrl`, `coverLetterFileName`, `sourceName`, `screeningAnswers`, `acceptedTerms`) are dumped into `Setting` (`group: "candidate_profile_meta"`, `key: candidate.id`).
- **RBAC / Actors:** Public (unauthenticated), Employee (internal apply), Recruiter/HR/Manager (manual add).
- **Approval Gates:** None (appropriate for application intake).
- **Handoff to Next Stage:** Candidate enters pipeline (`stage: "new"` from public apply vs `"applied"` expected in `/pipeline` at `hr-recruitment.routes.ts` L1678+).
- **Notifications:** `hr-email-auto-trigger.middleware.ts` L191 (`jobApplied`) matches **only** `POST /^\/hr\/recruitment\/(candidates|applications)$/i` — **public `/api/public/jobs/:jobId/apply` and internal `/me/recruitment/.../apply` NEVER trigger `jobApplied` email!** Also middleware reads `d?.name || d?.fullName || b?.name` while Prisma uses `fullName`.
- **Bugs / Gaps:**
  - **CRITICAL:** `careers/[id]/apply/page.tsx` encodes resume as base64 Data URL (`readFileAsDataUrl`) into `resumeUrl`, which is `VarChar(500)` in `schema.prisma` L2294 → DB value-too-long failure for real resumes.
  - Stage enum drift: public apply saves `"new"`; legacy `recruitment.routes.ts` `/candidates/:id/stage` excludes `"new"` and `"assessment"`.
  - Internal `me-recruitment.routes.ts` apply creates duplicate rows with no duplicate check.
  - Extended profile fields stored in `Setting` (`candidate_profile_meta`) are **never read** during preboarding or employee conversion.

### Stage 3: Candidate Screening
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/recruitment/candidates/page.tsx` (L1–931)
  - `CMS/src/app/(workspace)/hr/recruitment/candidates/[id]/page.tsx` (L1–382)
  - `CMS/src/app/(workspace)/hr/recruitment/pipeline/page.tsx` (L1–494)
- **Backend:**
  - `GET /api/(v1/)hr/recruitment/candidates/check-duplicate` (`hr-recruitment.routes.ts` L1364 → `RecruitmentService.checkCandidateDuplicate`, `recruitment.service.ts` L25)
  - `PUT /api/(v1/)hr/recruitment/candidates/:id/stage` (`hr-recruitment.routes.ts` L1633)
  - `GET /api/(v1/)hr/recruitment/pipeline` (`hr-recruitment.routes.ts` L1678)
  - Assessments: `hr-recruitment.routes.ts` L1706–1986 (`AssessmentTemplate`, `CandidateAssessment`)
- **Prisma Models & States:** `JobCandidate` (`stage`, `rating`, `screeningScore`), `AssessmentTemplate` (`schema.prisma` L2149), `CandidateAssessment` (L2169).
- **RBAC / Actors:** Recruiter / HR Admin / Hiring Manager / Manager (per router guard L18–33).
- **Approval Gates:** None.
- **Handoff to Next Stage:** Manual stage change via drag/dropdown in pipeline or candidate detail.
- **Notifications:** `hr-email-auto-trigger.middleware.ts` L66 triggers on `isStatusAction` (`PUT/PATCH /hr/recruitment/candidates/:id...` when `body.status` or `body.stage` present). No dedicated screening-rejection or assessment-invite email verified from `POST` assessment routes.
- **Bugs / Gaps:**
  - `candidates/page.tsx` **L180 hardcodes `allowDuplicate: true`** on manual create, bypassing `checkCandidateDuplicate`.
  - Stage taxonomy mismatch: `candidates/page.tsx` uses `new/screening/interview/offer/hired/rejected` (no `assessment`); `pipeline/page.tsx` uses `applied/screening/assessment/interview/offer/hired`; backend `/pipeline` expects `"offered"` instead of `"offer"`.

### Stage 4: Interview Scheduling
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/recruitment/interviews/page.tsx`
  - `CMS/src/app/(workspace)/me/recruitment/interviews/page.tsx` (L1–254)
- **Backend:**
  - `POST /api/(v1/)hr/recruitment/interviews` (`hr-recruitment.routes.ts` L2102) — integrates `VideoConferenceOrchestrator` and `OutboxService.publish("INTERVIEW_SCHEDULED")`
  - `POST /api/(v1/)hr/recruitment/interviews/check-conflict` (`hr-recruitment.routes.ts` L1974)
  - `PUT /api/(v1/)hr/recruitment/interviews/:id` (L2307), `POST /interviews/:id/cancel` (L2391)
  - `GET /api/(v1/)me/recruitment/interviews` (`me-recruitment.routes.ts` L98)
- **Prisma Models & States:** `JobCandidateInterview` (`schema.prisma` L2333–2358), `InterviewTypeMaster` (L2054), `InterviewRoundMaster` (L2072). Additional panelists (`interviewerIds`) stored in `Setting` (`group: "interview_meta"`).
- **RBAC / Actors:** HR / Recruiter / Manager schedule; Interviewer reads own assigned interviews in `/me/recruitment/interviews`.
- **Approval Gates:** None.
- **Handoff to Next Stage:** Manual. `POST /api/(v1/)hr/recruitment/interviews` does **NOT** auto-advance candidate `stage` to `"interview"` (only legacy `POST /api/recruitment/candidates/:id/interviews` does).
- **Notifications:** `hr-email-auto-trigger.middleware.ts` L162–175 triggers `interviewCreate` on `POST /hr/recruitment/interviews`, plus `OutboxService.publish("INTERVIEW_SCHEDULED")`. Note middleware extracts `d?.candidate?.name` (Prisma uses `fullName`).
- **Bugs / Gaps:**
  - **Conflict check unused:** `POST /interviews` never calls `RecruitmentService.checkInterviewConflict`, and `interviews/page.tsx` has **zero calls** to `check-conflict` (confirmed via `Select-String`).
  - **Multi-panelist visibility bug:** Only `interviewerIds[0]` is stored on `JobCandidateInterview.interviewerId`, so `GET /me/recruitment/interviews` hides interviews from co-interviewers/panelists #2+.

### Stage 5: Interview Feedback
- **Status:** `PARTIALLY IMPLEMENTED` (split between 2 incompatible endpoints)
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/recruitment/interviews/[id]/page.tsx` (calls `/feedback`)
  - `CMS/src/app/(workspace)/me/recruitment/interviews/page.tsx` (calls `/scorecard`)
- **Backend:**
  - `POST /api/(v1/)hr/recruitment/interviews/:id/feedback` (`hr-recruitment.routes.ts` L2432) — writes into `Setting` (`interview_meta.feedbackList`), accepts `"Strong Hire"/"Hire"/"Maybe"/"Reject"/"Strong Reject"`, does **NOT** set `status: "completed"`.
  - `POST /api/(v1/)hr/recruitment/interviews/:id/scorecard` (`hr-recruitment.routes.ts` L2514) — writes `criteriaRatingsJson`, requires `["STRONG_YES","YES","NEUTRAL","NO","STRONG_NO"]`, sets `status: "completed"`.
  - Legacy `PUT /api/recruitment/candidates/:id/scorecard` (`recruitment.routes.ts` L653–678) — updates `JobCandidate.rating` / `interviewerNotes`.
- **Prisma Models & States:** `JobCandidateInterview` (`criteriaRatingsJson`, `status`), `Setting` (`interview_meta`), `JobCandidate` (`rating`, `interviewerNotes`).
- **RBAC / Actors:** Self-service allowed for `POST /interviews/:id/(scorecard|feedback)` (`hr-recruitment.routes.ts` L28).
- **Approval Gates:** None.
- **Handoff to Next Stage:** Manual. Neither `/feedback` nor `/scorecard` updates `JobCandidate.rating` or advances stage.
- **Notifications:** **MISSING** — `hr-email-auto-trigger.middleware.ts` L34–37 defines `isStatusAction` for `isUpdate` (`PUT`/`PATCH`) only, NOT `POST .../feedback` or `POST .../scorecard`, so interview feedback submission never triggers `interviewStatusUpdate` email.
- **Bugs / Gaps:** Dual incompatible schemas/enums between HR UI (`/feedback` in `Setting`) and Interviewer portal (`/scorecard` in DB column).

### Stage 6: Selection
- **Status:** `MISSING`
- **Frontend:** None. No selection decision screen, panel debrief view, or approval action.
- **Backend:** None. No `selected` stage gate or hiring-manager sign-off endpoint.
- **Prisma Models & States:** `JobCandidate.stage` has no dedicated `selected` workflow state; candidates jump directly from `interview` to `offer`/`offered`.
- **RBAC / Actors:** N/A (any HR/Recruiter/Manager can move stage directly).
- **Approval Gates:** **MISSING.**
- **Handoff to Next Stage:** Manual drag/dropdown directly to offer creation.
- **Notifications:** **MISSING.**
- **Bugs / Gaps:** Zero separation between completing interviews and generating a binding compensation offer.

### Stage 7: Offer Generation
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/recruitment/offers/page.tsx` (L1–1006)
  - `CMS/src/app/(workspace)/hr/recruitment/offers/[id]/page.tsx` (L1–219)
- **Backend:**
  - `POST /api/(v1/)hr/recruitment/offers` (`hr-recruitment.routes.ts` L2602–2677)
  - `PUT /api/(v1/)hr/recruitment/offers/:id` (`hr-recruitment.routes.ts` L2679–2745)
  - `GET /api/(v1/)hr/recruitment/offers`, `/:id` (L2561, L2581)
- **Prisma Models & States:** `CandidateOffer` (`schema.prisma` L2197–2234: `annualCtc`, `monthlyGross`, `ctcStructureJson`, `joiningDate`, `expiresAt`, `templateId`, `offerLetterHtml`, `approvedBy`, `approvedAt`, `status`), `OfferTemplate` (L2089–2105).
- **RBAC / Actors:** Any user matching `hrRecruitmentRouter` guard (HR Admin, Recruiter, Hiring Manager, Manager).
- **Approval Gates:** Optional `approvedBy` string accepted on create as raw field, not enforced.
- **Handoff to Next Stage:** Manual status update or separate email modal.
- **Notifications:** **BUG** — `hr-email-auto-trigger.middleware.ts` L219 fires `offerCreate` immediately on `POST /hr/recruitment/offers` **even when `status === "draft"`**! Moreover, middleware reads `d?.candidate?.name` (Prisma returns `fullName`) and `d?.salary || d?.offeredSalary` (Prisma returns `annualCtc`), producing empty/fallback variables.
- **Bugs / Gaps:**
  - `templateId` is persisted, **but `offerLetterHtml` is NEVER rendered/populated** on create or update (`hr-recruitment.routes.ts` L2635–2652).
  - `ctcStructureJson` defaults to `{}` — UI only collects a single `salary` number, no CTC breakup, no Basic ≥ 50% Wage Code validation, no link to `SalaryStructure`.
  - "Position in Band" bar in `offers/page.tsx` is purely visual, not a policy guardrail.

### Stage 8: Offer Approval
- **Status:** `PARTIALLY IMPLEMENTED` (severely flawed & bypassed)
- **Frontend:** `offers/page.tsx` lets HR pick `approvedBy` on create, **NEVER calls `POST /offers/:id/approve`**, and `normalizeOfferStatus` (L53) maps `"approved"` → `"sent"`!
- **Backend:**
  - `POST /api/(v1/)hr/recruitment/offers/:id/approve` (`hr-recruitment.routes.ts` L2756–2774)
  - **Bypass:** `PUT /api/(v1/)hr/recruitment/offers/:id` (L2679–2745) lets any permitted user set `status: "sent"` or `"accepted"` directly with zero approval check.
- **Prisma Models & States:** `CandidateOffer.status`, `approvedAt`, `approvedBy` (`schema.prisma` L2197–2234). Does NOT use `WorkflowDefinition`/`ApprovalRequest`.
- **RBAC / Actors:** Router-level guard only — **no check** that caller is the designated `approvedBy` approver, Finance, or HR Admin.
- **Approval Gates:** **BROKEN / BYPASSABLE.**
- **Handoff to Next Stage:** None (manual).
- **Notifications:** **MISSING** — no approval-requested or offer-approved email/in-app notification.
- **Bugs / Gaps:**
  - **CRITICAL TENANT ISOLATION / IDOR BUG (`hr-recruitment.routes.ts` L2761–2768):** `db.candidateOffer.update({ where: { id: req.params.id }, ... })` has **no `findFirst({ where: { id, tenantId } })` check**! (Contrast with `PUT /offers/:id` L2683 which properly checks `tenantId`.)
  - Caller can self-approve their own created offer.

### Stage 9: Offer Release
- **Status:** `MANUAL / DISCONNECTED`
- **Frontend:** `offers/page.tsx` flips status to `"sent"` via `PUT /offers/:id`, and provides a separate manual `ModuleEmailSendDialog` ("Email Candidate").
- **Backend:** **No `POST /offers/:id/send` endpoint**, no candidate-facing offer view/token URL. Only generic `PUT /offers/:id` sets `sentAt` when `status === "sent"` (L2726–2728).
- **Prisma Models & States:** `CandidateOffer.status = "sent"`, `sentAt`.
- **RBAC / Actors:** Any user matching `hrRecruitmentRouter` guard.
- **Approval Gates:** **MISSING** (`PUT /offers/:id` accepts `status: "sent"` directly from `draft`).
- **Handoff to Next Stage:** Manual. Candidate cannot view/accept online.
- **Notifications:** Manual only via `ModuleEmailSendDialog` (separate from draft `offerCreate` auto-email bug).
- **Bugs / Gaps:** No PDF/HTML offer letter link, no candidate authentication/token portal for offer acceptance.

### Stage 10: Offer Acceptance
- **Status:** `PARTIALLY IMPLEMENTED` (HR-recorded only; no candidate e-sign)
- **Frontend:** `offers/page.tsx` L218–222 calls `POST /hr/recruitment/offers/${statusTarget.id}/accept` when HR manually updates status to `"accepted"`.
- **Backend:** `POST /api/(v1/)hr/recruitment/offers/:id/accept` (`hr-recruitment.routes.ts` L2776–2790) → `RecruitmentService.acceptOfferAndInitOnboarding` (`recruitment.service.ts` L321–463).
- **Prisma Models & States:** Sets `CandidateOffer.status = "accepted"`, `respondedAt = now`, `JobCandidate.stage = "offered"` (**not** `"accepted"`/`"hired"`), creates `CandidateOnboarding` (`status: "pending"`) + seeded `CandidateOnboardingTask[]`.
- **RBAC / Actors:** HR/Recruiter/Manager clicks on behalf of candidate. No candidate actor exists.
- **Approval Gates:** **MISSING** — `acceptOfferAndInitOnboarding` does NOT check that `offer.status` is `"sent"`/`"approved"`, nor whether `offer.expiresAt` has passed.
- **Handoff to Next Stage:** **Auto-creates `CandidateOnboarding`** (System A), **does NOT auto-create `PreboardingCase`** (System B)!
- **Notifications:** **MISSING** — no acceptance confirmation email or in-app alert to HR/hiring manager/IT/candidate.
- **Bugs / Gaps:**
  - Never populates `eSignedAt` or `eSignIp` on `CandidateOffer`.
  - If `POST /offers/:id/accept` fails, `offers/page.tsx` silently falls back to `PUT /offers/:id { status: "accepted" }`, skipping onboarding creation.
  - `acceptOfferAndInitOnboarding` L361 does NOT check for an existing `CandidateOnboarding` (`candidateId` is `@unique` in `schema.prisma` L2239), so accepting a second offer for the same candidate throws a unique-constraint crash.
  - Line 379 hardcodes `category: "general"` for all template-seeded tasks, losing `item.category`.

### Stage 11: Preboarding
- **Status:** `PARTIALLY IMPLEMENTED` (Dual Disconnected Systems)
- **Frontend:**
  - System A (Core): `CMS/src/app/(workspace)/hr/recruitment/candidate-onboarding/page.tsx` (L1–1061, re-exported by `onboarding/page.tsx`), `[id]/page.tsx` (L1–227), `onboarding-checklists/page.tsx` (L1–1086), `me/recruitment/onboarding/page.tsx` (L1–119)
  - System B (Add-on): `CMS/src/app/(workspace)/hr/recruitment/preboarding/page.tsx` (L1–877), `CMS/src/app/portal/preboarding/[token]/page.tsx` (L1–468)
- **Backend:**
  - System A: `hr-recruitment.routes.ts` L2828–3100+ (`/candidate-onboarding`)
  - System B: `preboarding-bgv.routes.ts` (`/api/(v1/)hr/preboarding/*` gated by `requireAddon("preboarding-bgv")`, `/api/(v1/)public/preboarding/:token/*`)
- **Prisma Models & States:**
  - System A: `CandidateOnboarding` (`schema.prisma` L2236–2261), `CandidateOnboardingTask` (L2263–2285), `OnboardingChecklistTemplate` (L2107), `OnboardingCheckItem` (L2128).
  - System B: `PreboardingCase` (L8645–8691), `PreboardingDocument` (L8717–8742), `CandidateVerificationCheck` (L8693–8715).
- **RBAC / Actors:** System A allows HR/Recruiter/Manager + self-service buddy/candidate task updates (L29, L3064–3080). System B uses `requirePreboardAdmin` (`preboarding-bgv.routes.ts` L20–34: role list includes `recruiter`, `hr`, bypassing permission overrides) + unauthenticated tokenized portal.
- **Approval Gates:** None on creating preboarding cases.
- **Handoff to Next Stage:** Manual. System A (`CandidateOnboarding`) never feeds System B (`PreboardingCase`), and `PreboardingCase.onboardingId` is never populated when created from an offer.
- **Notifications:** **MISSING** — `POST /api/(v1/)hr/preboarding/cases` does NOT send a portal invitation email or in-app notification; HR must manually copy the link.
- **Bugs / Gaps:**
  - **Self-service 403 bug:** `me/recruitment/onboarding/page.tsx` L39 sends `{ status: "verified" }` when a buddy/employee clicks "Mark Done", which `hr-recruitment.routes.ts` L3075–3080 **explicitly rejects with 403 `HR_VERIFICATION_REQUIRED`**.
  - **Add-on split-brain:** Tenants without `preboarding-bgv` add-on have no public candidate portal, no structured KYC inputs, and no BGV order flow.

### Stage 12: Employee Info Collection
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:**
  - System B: `CMS/src/app/portal/preboarding/[token]/page.tsx` (collects `personalDetailsJson` — DOB, gender, father/spouse name, present/permanent address, emergency contact, etc.)
  - System A: `candidate-onboarding/[id]/page.tsx` (free-text task `notes` only — no structured info form!)
- **Backend:** `publicPreboardingRouter` (`preboarding-bgv.routes.ts`) saves `personalDetailsJson`; System A has only `PUT /candidate-onboarding/:id/tasks/:taskId` (`hr-recruitment.routes.ts` L3015).
- **Prisma Models & States:** `PreboardingCase.personalDetailsJson` (`schema.prisma` L8645–8691).
- **RBAC / Actors:** Candidate via secret token (System B) or HR/Buddy manually editing task notes (System A).
- **Approval Gates:** None.
- **Handoff to Next Stage:** Feeds `computePreboardingProgress` (`preboarding-verification.service.ts`) — personal details = 20% of `progressPct`.
- **Notifications:** **MISSING** (no email/in-app alert when candidate submits personal details).
- **Bugs / Gaps:** `POST /api/(v1/)hr/preboarding/cases` does **NOT** pre-fill `personalDetailsJson` from `Setting` (`candidate_profile_meta`) already collected during Career Apply (duplicate entry!).

### Stage 13: Document Collection
- **Status:** `PARTIALLY IMPLEMENTED` (**broken file upload in portal**)
- **Frontend:**
  - System B: `CMS/src/app/portal/preboarding/[token]/page.tsx` **L147 sends fake URL `fileUrl: "uploaded://" + encodeURIComponent(file.name)`** — actual file bytes are NEVER uploaded or stored anywhere!
  - System A: `candidate-onboarding/[id]/page.tsx` has no file upload UI for tasks.
- **Backend:** `POST /api/(v1/)public/preboarding/:token/documents/:docId/upload` (`preboarding-bgv.routes.ts`).
- **Prisma Models & States:** `PreboardingDocument` (`fileName`, `fileUrl`, `status`), `CandidateOnboardingTask.documentUrl`.
- **RBAC / Actors:** Candidate (via token) or HR.
- **Approval Gates:** Document review required in Stage 14, though NOT enforced at conversion in System B.
- **Handoff to Next Stage:** Updates `progressPct` (documents = 30%).
- **Notifications:** **MISSING** (no alert to HR on document upload).
- **Bugs / Gaps:**
  - **CRITICAL:** `portal/preboarding/[token]/page.tsx` L147 fakes document upload (`uploaded://...`), so HR has no real file to review or download.
  - No check in `publicPreboardingRouter` if `rec.status === "converted"` on portal mutations.

### Stage 14: Document Verification
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:**
  - System B: `CMS/src/app/(workspace)/hr/recruitment/preboarding/page.tsx` (verify/reject document dialog)
  - System A: `candidate-onboarding/[id]/page.tsx` (HR marks task `verified`/`rejected`)
- **Backend:**
  - System B: `POST /api/(v1/)hr/preboarding/cases/:id/documents/:docId/review` (`preboarding-bgv.routes.ts` L430–448)
  - System A: `PUT /api/(v1/)hr/recruitment/candidate-onboarding/:id/tasks/:taskId` (`hr-recruitment.routes.ts` L3015–3096, blocks non-HR from setting `"verified"` at L3075–3080)
- **Prisma Models & States:** `PreboardingDocument` (`status: verified|rejected`, `rejectionReason`, `verifiedBy`, `verifiedAt`), `CandidateOnboardingTask` (`status: pending|in_progress|submitted|completed|verified|rejected`, `verifiedAt`).
- **RBAC / Actors:** HR/Recruiter (System B `requirePreboardAdmin`), HR/Admin (System A `verified` status guard).
- **Approval Gates:** Enforced in System A conversion (`recruitment.service.ts` L512–529 checks mandatory tasks `completed|verified`), **NOT enforced in System B conversion** (`preboarding-bgv.routes.ts` L450–475 never checks `progressPct`, `readyToJoin`, or doc status!).
- **Handoff to Next Stage:** Recomputes `progressPct` (System B) or parent `CandidateOnboarding.status` (System A).
- **Notifications:** **MISSING** — rejecting a document in System B (`preboarding-bgv.routes.ts` L430–448) sends **zero email/in-app notification** to the candidate to re-upload.
- **Bugs / Gaps:** `PreboardingDocument` files are never copied into `CompanyDocument` when converted to Employee.

### Stage 15: Background Verification (BGV)
- **Status:** `STUB / SANDBOX ONLY` (System B) / `MANUAL / DISCONNECTED` (System A)
- **Frontend:** `CMS/src/app/(workspace)/hr/recruitment/preboarding/page.tsx` (KYC modal L780–875 for PAN/Aadhaar/Bank Penny-Drop/UAN + BGV Order action).
- **Backend:**
  - `POST /api/(v1/)hr/preboarding/cases/:id/order-bgv` (`preboarding-bgv.routes.ts`) → synchronous `runSandboxBgvOrderAdapter` (`preboarding-verification.service.ts`), immediately sets `bgvStatus: "verified"` (`GREEN_CLEAR`).
  - `POST /api/(v1/)hr/preboarding/cases/:id/verify-kyc` and `POST /api/(v1/)public/preboarding/:token/verify-kyc` → synchronous `runSandboxKycAdapter`.
  - System A only has a free-text `bgvStatus` field on `CandidateOnboarding` (no vendor endpoint).
- **Prisma Models & States:** `PreboardingCase.bgvStatus`, `kycProfileJson`, `CandidateVerificationCheck` (`schema.prisma` L8693–8715), `CandidateOnboarding.bgvStatus`.
- **RBAC / Actors:** HR/Recruiter (`requirePreboardAdmin`) or Candidate (token portal for KYC).
- **Approval Gates:**
  - System A conversion (`recruitment.service.ts` L512–520) checks `bgvStatus` in `["passed","completed","verified","waived"]` (unless `forceConversion`).
  - System B `computePreboardingProgress` does **NOT** require `bgvStatus === "verified"` for `readyToJoin: true` (only 20% personal + 30% docs + 30% [2 of 3 KYC] + 20% esign), and `convert-to-employee` checks **nothing**!
- **Handoff to Next Stage:** Manual click on Convert to Employee.
- **Notifications:** **MISSING** (no notification on BGV initiation, pass, flag, or KYC failure).
- **Bugs / Gaps:**
  - No real async BGV vendor API or webhook handler — purely deterministic sandbox adapters.
  - `publicPreboardingRouter` `POST /:token/verify-kyc` lacks `rec.status === "converted"` check and lacks route-specific rate limiting beyond global `publicApiRateLimiter`.
  - `preboarding-bgv.routes.ts` L517 writes `kyc.aadhaarMasked` (`XXXX-XXXX-1234`) directly into `Employee.aadhaar`.

### Stage 16: Employee ID Generation
- **Status:** `PARTIALLY IMPLEMENTED` (central service exists, bypassed in 4 of 5 creation paths!)
- **Frontend:** `CMS/src/app/(workspace)/hr/employees/new/page.tsx` L250–266 calls `GET /hr/employees/system-id/preview` and pre-fills `formData.employeeCode` (which then **overrides** the counter inside `createEmployeeAtomic`!).
- **Backend:** `EmployeeSystemIdService.generateSystemId` (`employee-system-id.service.ts`) — atomic PostgreSQL counter with configurable prefix/location/digits/separator (`GET/PUT /api/(v1/)hr/employees/system-id/{preview,config}`).
- **Prisma Models & States:** `Employee.employeeCode` (`schema.prisma` L465–652), `Setting` counter/config.
- **RBAC / Actors:** HR Admin configures format; generated during employee creation.
- **Approval Gates:** None.
- **Handoff to Next Stage:** Passed into `Employee.employeeCode`.
- **Notifications:** None.
- **Bugs / Gaps:**
  - `EmployeeService.createEmployeeAtomic` (`employee.service.ts` L375–376): `const systemId = await generateSystemId(...); const finalEmployeeCode = input.employeeCode ? input.employeeCode.trim() : systemId;` — **whenever callers pass `employeeCode`, `employeeCode` diverges from `metadata.systemId`!**
  - `recruitment.service.ts` L537–540 passes `EMP-${String(empCount + 1).padStart(4, "0")}` (collision-prone after deletions, bypasses config!).
  - `preboarding-bgv.routes.ts` L477–479 uses random `EMP-${year}-${hex}`.
  - Legacy `recruitment.routes.ts` L714–715 uses random `EMP-${4digits}`.
  - `workspace.routes.ts` L2291–2293 uses `EMP-${count+1}-${hex}`.

### Stage 17: Employee Record Creation
- **Status:** `PARTIALLY IMPLEMENTED` (fragmented across 3 conversion + 3 direct-create paths)
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/recruitment/candidates/page.tsx` L210 (`POST /hr/recruitment/candidates/${cand.id}/convert-to-employee` with empty body `{}` — no override/salary/manager dialog or `ONBOARDING_INCOMPLETE` remediation UI!)
  - `CMS/src/app/(workspace)/hr/recruitment/preboarding/page.tsx` (convert button → `POST /hr/preboarding/cases/:id/convert-to-employee`)
  - `CMS/src/app/(workspace)/hr/employees/new/page.tsx` (5-step wizard → `POST /hr/employees`)
  - `CMS/src/components/hr/quick-hire-drawer.tsx` (L1–438)
- **Backend:** See **Part B** for complete side-by-side comparison of all 6 creation endpoints.
- **Prisma Models & States:** `Employee` (`schema.prisma` L465–652), `ShiftRoster`, `CompanyDocument`, `EmployeeSalaryAssignment`, `GeneratedLetter`, `AuditLog`, `OutboxEvent`.
- **RBAC / Actors:**
  - `hr-recruitment.routes.ts` L1656 has **no `requirePermission("hrm.employees.create")`** and **no `requireWithinLimit("seats")`/`lockWorkspaceCapacity`** — any `manager`/`recruiter` can convert a candidate (even with `forceConversion: true`)!
  - `preboarding-bgv.routes.ts` L450 also lacks `requirePermission("hrm.employees.create")`, `requireWithinLimit("seats")`, and `lockWorkspaceCapacity`!
  - Legacy `recruitment.routes.ts` L680–688 properly enforces `requireHrAdminGuard` + `lockWorkspaceCapacity`.
- **Approval Gates:** None on preboarding conversion; optional `forceConversion` bypass on `hr-recruitment` conversion without requiring HR Admin specifically.
- **Handoff to Next Stage:**
  - `EmployeeService.createEmployeeAtomic` (`employee.service.ts` L589–615) runs `provisionDay1Defaults`, `dispatchLifecycleProvisioningEvent` (SCIM), `autoEnrollEmployeeInMatchingLearningPlans` (LMS), and `NotificationService.sendNotification` **to `actorId` (the HR creator, not the new employee)**.
  - `preboarding-bgv.routes.ts` skips `createEmployeeAtomic`, `dispatchLifecycleProvisioningEvent`, and LMS auto-enrollment.
  - Legacy `recruitment.routes.ts` skips ALL post-commit provisioning.
- **Notifications:** **BUG** — `hr-email-auto-trigger.middleware.ts` L120 matches `POST /^(\/hr\/employees|\/employees)$/i` for `employeeCreate` email — **neither `/candidates/:id/convert-to-employee` nor `/preboarding/cases/:id/convert-to-employee` triggers `employeeCreate` email!**
- **Bugs / Gaps:**
  - **12× salary bug** in `recruitment.service.ts` L545 (`annualCtc` → `Employee.salary` monthly column) and zero `EmployeeSalaryAssignment` row created!
  - `candidates/page.tsx` L210 passes `{}`, giving HR no way to set `managerId`, `salary` basis, `taxRegime`, or view missing checklist items cleanly.

### Stage 18: IT Asset Allocation
- **Status:** `MANUAL / DISCONNECTED`
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/assets/page.tsx` (L1–113)
  - `CMS/src/app/(workspace)/hr/assets/_tabs/inventory-tab.tsx` L373 (`POST /hr/assets/${assignTarget!.id}/assign`)
  - `CMS/src/app/(workspace)/hr/assets/[id]/page.tsx` L115 (`POST /hr/assets/${assetId}/assign`)
- **Backend:**
  - `POST /api/(v1/)hr/assets/:id/assign` (`hr-assets.routes.ts` L1249–1310+) — NOT gated by `requireAddon("asset-management")` (inconsistent with `assetsRouter` at `index.ts` L971–972 which IS gated!).
  - Employee acknowledgement: `POST /api/(v1/)me/assets/assignments/:id/acknowledge` (`me-assets.routes.ts`).
- **Prisma Models & States:** `Asset` (`schema.prisma` L1772–1816), `AssetAssignment` (L1818–1840), `AssetRequest` (L1842–1861), `AssetActivityLog`.
- **RBAC / Actors:** `requireAssetAdmin` assigns; Employee acknowledges in `/me/assets`.
- **Approval Gates:** None on direct assign.
- **Handoff to Next Stage:** None — **no automatic asset request/allocation ticket is created on candidate conversion or employee hire!**
- **Notifications:** Creates in-app `Notification` (`linkTo: "/me/assets"`), **NO email notification**.
- **Bugs / Gaps:** Completely disconnected from onboarding (only static fallback text `"IT Hardware & Email Provisioning"` inside `CandidateOnboardingTask` if no template exists, `recruitment.service.ts` L415).

### Stage 19: Access Credential Creation
- **Status:** `PARTIALLY IMPLEMENTED` (security & delivery gaps)
- **Frontend:**
  - `hr/employees/new/page.tsx` (`createLoginAccount`, `password`, `userRole`)
  - No password/role selector on `candidates/page.tsx` or `preboarding/page.tsx` conversion actions.
- **Backend:**
  - `provisionEmployeeUser` (`server/src/lib/auth-helpers.ts`) called by `createEmployeeAtomic`, `preboarding-bgv.routes.ts`, and legacy `recruitment.routes.ts`.
  - `POST /api/workspace/users` (`workspace.routes.ts` L2150–2320) — **only** path that emails `org-user-created` template (+ WhatsApp), alongside legacy `employees.routes.ts` L410.
  - Password recovery endpoints (`auth.routes.ts` verified): `POST /forgot-password` (L1101), `POST /verify-reset-otp` (L1200), `POST /reset-password` (L1256), `POST /verify-email` (L1345), `POST /change-password/request-otp` (L4474), `POST /change-password` (L4559). **No `/invite` or `/set-password` token-invite flow exists!**
- **Prisma Models & States:** `User` (`schema.prisma` L12–52), `Profile` (L404–418), `UserRole` (L420–431), `UserRoleAssignment`.
- **RBAC / Actors:** All 3 conversion endpoints hardcode `userRole: "employee"` (no role picker).
- **Approval Gates:** None.
- **Handoff to Next Stage:** None.
- **Notifications:** **MISSING** on all 3 conversion flows and on `POST /api/(v1/)hr/employees` (`createEmployeeAtomic` never calls `sendSubscriptionLifecycleEmail("org-user-created")`)!
- **Bugs / Gaps:**
  - **CRITICAL:** `EmployeeService.createEmployeeAtomic` (`employee.service.ts` L328) defaults blank passwords to **hardcoded `"Employee@123"`**!
  - `preboarding-bgv.routes.ts` L487–489 generates random `Welcome@<hex>`, never returns it in API response, and never emails it → **new hire is locked out** until manual Forgot Password!
  - Legacy `recruitment.routes.ts` conversion omits `password` → random 24-byte password, never emailed.
  - `workspace.routes.ts` L2173 generates `User#<6chars>` via `Math.random()` (weak PRNG) if password omitted.

### Stage 20: Department Assignment
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:** Selected in `JobPostingWizard`, `offers/page.tsx`, `preboarding/page.tsx`, `hr/employees/new/page.tsx`.
- **Backend:** Carried into `Employee.departmentId` during all 3 conversions.
- **Prisma Models & States:** `JobPosting.departmentId`, `CandidateOffer.departmentId`, `PreboardingCase.departmentId`, `Employee.departmentId`.
- **RBAC / Actors:** HR/Recruiter/Manager.
- **Approval Gates:** None.
- **Handoff to Next Stage:** Direct DB field on `Employee`.
- **Notifications:** None on conversion.
- **Bugs / Gaps:** `RecruitmentService.convertCandidateToEmployee` (`recruitment.service.ts` L542) uses `candidate.jobPosting?.departmentId` and **ignores `latestOffer?.departmentId`** (and similarly ignores `latestOffer?.designationId` and `latestOffer?.branchId`)!

### Stage 21: Manager Assignment
- **Status:** `MANUAL / DISCONNECTED`
- **Frontend:** Only available post-hire (edit employee / `/hr/organization/manager-changes`) or on manual `hr/employees/new/page.tsx`.
- **Backend:** `EmployeeService.createEmployeeAtomic` supports `managerId`/`reportingToId` and validates hierarchy (`employee.service.ts` L379–385), **but none of the 3 conversion endpoints pass `managerId`!**
- **Prisma Models & States:** `Employee.managerId` exists; **`managerId` does NOT exist on `CandidateOffer`, `CandidateOnboarding`, or `PreboardingCase`**. Only `JobPosting.hiringManagerId` exists, and **zero conversion paths copy it**.
- **RBAC / Actors:** HR Admin post-hire.
- **Approval Gates:** None.
- **Handoff to Next Stage:** Broken — breaks Stage 24/25 `ProbationService.submitManagerReview` (which requires direct manager) and leave/expense approval routing until HR manually sets `managerId`!
- **Notifications:** None.
- **Bugs / Gaps:** Converted hires land with `Employee.managerId = null`, silently breaking downstream manager-review and approval chains.

### Stage 22: Induction
- **Status:** `MISSING`
- **Frontend:** None (verified via recursive grep for `/induction` across `CMS/src` — 0 hits).
- **Backend:** None (verified via recursive grep for `/induction` across `server/src` — 0 hits).
- **Prisma Models & States:** None. Only ad-hoc text items in `OnboardingChecklistTemplate` / `OnboardingCheckItem` or manually created `TrainingSession` records.
- **RBAC / Actors:** N/A.
- **Approval Gates:** N/A.
- **Handoff to Next Stage:** N/A.
- **Notifications:** **MISSING.**
- **Bugs / Gaps:** No induction agenda, session scheduling on hire, attendance sign-off, policy acknowledgement bundle tied to Day-1, or induction completion gate.

### Stage 23: Training
- **Status:** `PARTIALLY IMPLEMENTED` (Two disconnected training/LMS systems)
- **Frontend:**
  - `CMS/src/app/(workspace)/hr/training/employee-trainings/page.tsx` (calls `/hr/training/employee-trainings` & `/hr/training/programs`)
  - Employee view `/me/training/*`
- **Backend:**
  - Table-backed Training: `hr-training.routes.ts`, `training.routes.ts`, `me-training.routes.ts` (`TrainingCourse`, `TrainingSession`, `CourseEnrollment`).
  - Setting-backed LMS: `alumni-lms.service.ts` (`autoEnrollEmployeeInMatchingLearningPlans`, `phase3_lms` plans with `triggerType: "onboarding"` or `autoAssignOnOnboarding: true`), `lms.routes.ts`.
- **Prisma Models & States:** `TrainingCourse` (`schema.prisma` L2550), `CourseModule` (L2583), `CourseEnrollment` (L2599), `TrainingSession` (L7241), `SessionAttendance` (L7323), plus `Setting` (`phase3_lms`).
- **RBAC / Actors:** HR assigns; Employee completes.
- **Approval Gates:** None (no training completion gate before probation confirmation).
- **Handoff to Next Stage:** `EmployeeService.createEmployeeAtomic` (`employee.service.ts` L595–601) calls `autoEnrollEmployeeInMatchingLearningPlans` (fail-safe). **NOT called** by `preboarding-bgv.routes.ts` or legacy `recruitment.routes.ts`!
- **Notifications:** **MISSING** — no email or in-app notification verified on `LMS_AUTO_ENROLLED_ON_HIRE` or `POST /hr/training/employee-trainings`.
- **Bugs / Gaps:** Split-brain between `CourseEnrollment` (shown in `/hr/training/employee-trainings`) and `Setting`-backed LMS auto-enrollment plans.

### Stage 24: Probation Tracking
- **Status:** `PARTIALLY IMPLEMENTED` (**CRITICAL: never auto-created on hire!**)
- **Frontend:** `CMS/src/app/(workspace)/hr/lifecycle/probation/page.tsx` (L1–535 — overview stats, table, Extend up to 180d, Confirm, View notes). **Note: NO "Create Probation Record" button exists in this UI!**
- **Backend:**
  - `GET /api/(v1/)hr/lifecycle/probation`, `/overview`, `PUT/POST /:id/extend` (`hr-lifecycle.routes.ts` L2389–2390), `POST /:id/manager-review` (L2415–2428).
  - **Only creation endpoint in entire repo:** legacy `POST /api/probation` (`hrm-extensions.routes.ts` L684 — confirmed by recursive grep for `probationRecord.create`!).
  - Cron: `runProbationContractExpiryCron` (`probation-contract-expiry.cron.ts`, scheduled daily 01:15 UTC in `index.ts` L1220) sends 30d/15d/7d/due_today/overdue in-app alerts.
- **Prisma Models & States:** `ProbationRecord` (`schema.prisma` L5207–5228: `status`, `startDate`, `endDate`, `extendedUntil`, `probationPeriodDays`, `performanceRating`, `confirmedAt`, `notes`/`remarks`).
- **RBAC / Actors:** HR Admin extends/confirms (`requireHrAdmin`); direct Manager submits review (`ProbationService.submitManagerReview` enforces anti-self-review + direct manager check).
- **Approval Gates:** Manager review supported via API, **NOT required before HR confirmation**, and **UI has no button to submit/view manager review form**.
- **Handoff to Next Stage:** Manual HR click on Confirm.
- **Notifications:** Daily cron sends **in-app** notifications (30d/15d/7d/due_today/overdue); **NO email notification**.
- **Bugs / Gaps:**
  - **CRITICAL:** `probationRecord.create` is NEVER called by `createEmployeeAtomic`, any of the 3 conversion endpoints, or `QuickHireDrawer`! New hires **never appear** in `/hr/lifecycle/probation` unless created via legacy `POST /api/probation` (which has NO UI button on the probation page!).
  - **Status enum inconsistency:** `hrm-extensions.routes.ts` **L722** checks `status === "passed"` to set `confirmedAt`, whereas `ProbationService` and `hr/lifecycle/probation/page.tsx` use `"confirmed"`!
  - Because `Employee.managerId` is null after conversion (Stage 21), `submitManagerReview` cannot even identify a direct manager.

### Stage 25: Confirmation
- **Status:** `PARTIALLY IMPLEMENTED`
- **Frontend:** `CMS/src/app/(workspace)/hr/lifecycle/probation/page.tsx` (Confirm dialog L426–482 → `PUT /hr/lifecycle/probation/${id}/confirm`).
- **Backend:** `PUT/POST /api/(v1/)hr/lifecycle/probation/:id/confirm` (`hr-lifecycle.routes.ts` L2411–2412) → `ProbationService.confirmProbationWithLetter` (`probation.service.ts`). Sets `ProbationRecord.status = "confirmed"`, logs `EmployeeEvent` (`CONFIRMED`), auto-generates `GeneratedLetter` (`CONFIRMATION_LETTER`, non-blocking), sends in-app notification.
- **Prisma Models & States:** `ProbationRecord`, `EmployeeEvent`, `GeneratedLetter` (`schema.prisma` L7583–7603).
- **RBAC / Actors:** `requireHrAdmin`.
- **Approval Gates:** No multi-level approval (single HR Admin click; no requirement that manager review was submitted first).
- **Handoff to Next Stage:** End of onboarding lifecycle (permanent employee).
- **Notifications:** In-app notification to employee; **NO email notification** (no confirmation letter email attachment sent).
- **Bugs / Gaps:**
  - Confirmation does **NOT** trigger any downstream revision (salary confirmation increment, leave policy switch from probation to permanent, or notice period update).
  - Status enum bug (`"passed"` vs `"confirmed"`) in legacy `PUT /api/probation/:id` (`hrm-extensions.routes.ts` L722).
  - `hr/lifecycle/probation/page.tsx` has no direct download/view link to the generated confirmation letter (toast shows letter number only).

---

## PART B: Exact Field-by-Field Conversion Trace

### Conversion Entrypoints Found in Codebase
| Flow | Endpoint | Service / Handler | Uses `createEmployeeAtomic`? | Creates `EmployeeSalaryAssignment`? | Copies Docs to `CompanyDocument`? | Calls `EmployeeSystemIdService`? | Seat Limit Lock? | Sends Welcome Email? |
|---|---|---|---|---|---|---|---|---|
| **1. Legacy Recruitment Convert** | `POST /api/recruitment/candidates/:id/convert-to-employee` | `recruitment.routes.ts` L680 | NO | NO | NO | NO (`EMP-XXXX` random) | YES (`lockWorkspaceCapacity`) | NO |
| **2. Authoritative Recruitment Convert** | `POST /api/(v1/)hr/recruitment/candidates/:id/convert-to-employee` | `hr-recruitment.routes.ts` L1656 → `recruitment.service.ts` L470 | YES | NO | YES (`resumeUrl` + `task.documentUrl`) | Bypassed for `employeeCode` (`EMP-000N` count+1 overrides `systemId`!) | NO | NO |
| **3. Preboarding Add-on Convert** | `POST /api/(v1/)hr/preboarding/cases/:id/convert-to-employee` | `preboarding-bgv.routes.ts` L450 | NO | YES (`annualCtc`, `monthlyCtc`) | NO (`PreboardingDocument` dropped!) | NO (`EMP-YYYY-HEX`) | NO | NO |
| **4. Manual HR Wizard** | `POST /api/(v1/)hr/employees` | `hr-employees.routes.ts` L74 → `createEmployeeAtomic` | YES | NO | YES | Preview passed as `employeeCode` | Check route/middleware | Middleware `employeeCreate` (NO login password email!) |
| **5. Legacy Employee Create** | `POST /api/employees` | `employees.routes.ts` L230 | NO | NO | NO | NO | — | YES (L410 email+WhatsApp) |
| **6. Workspace User + Emp Profile** | `POST /api/workspace/users` (`createEmployeeProfile: true`) | `workspace.routes.ts` L2150–2320 | NO | NO | NO | NO (`EMP-000N-HEX`) | — | YES (`org-user-created` email+WA) |

### 1. Fields Automatically Carried Over (Source → Target)
- **`JobCandidate` → `Employee`**
  - `fullName` (split) → `firstName`, `lastName` (all 3 flows)
  - `email` (lowercased/trimmed) → `email` (all 3 flows)
  - `phone` → `phone` (all 3 flows; Flow 2 normalizes E.164 via `normalizePhoneE164`)
  - `resumeUrl` → `CompanyDocument` (Flow 2 only; **dropped in Flows 1 & 3**)
  - `jobPosting.title` → `Employee.position` (Flows 1 & 2)
  - `jobPosting.departmentId` → `Employee.departmentId` (Flows 1 & 2; **Flow 2 ignores `latestOffer.departmentId`!**)
  - `jobPosting.designationId` → `Employee.designationId` (Flow 2 only; **Flow 2 ignores `latestOffer.designationId`!**)
  - `jobPosting.branchId` → `Employee.branchId` (Flow 2 only; **Flow 2 ignores `latestOffer.branchId`!**)
  - `jobPosting.employmentType` → `Employee.employmentType` (Flow 1 only; Flow 2 hardcodes `"full_time"` default because it doesn't pass `employmentType`!)
- **`CandidateOffer` → `Employee`**
  - `annualCtc` → `Employee.salary` (Flow 2 only — **BUG: stored as raw annual amount in monthly column!**)
  - `joiningDate` → `Employee.joinedAt` (Flow 2 fallback if `latestOnboarding.joiningDate` null)
- **`CandidateOnboardingTask` → `Employee` / `CompanyDocument`** (Flow 2 ONLY, via fragile regex scraping on `description`/`notes`!)
  - Regex matches for `pan` (`[A-Z]{5}[0-9]{4}[A-Z]`), `aadhaar` (`\d{12}`), `uan` (`\d{12}`), `bankAccount` (`\d{9,18}`), `bankIfsc` (`[A-Z]{4}0[A-Z0-9]{6}`) → `Employee` columns
  - `task.documentUrl` → `CompanyDocument` (`status: "pending_verification"`)
- **`PreboardingCase` → `Employee` / `EmployeeSalaryAssignment` / `GeneratedLetter`** (Flow 3 ONLY)
  - `candidateName`, `candidateEmail`, `candidatePhone` → `firstName`, `lastName`, `email`, `phone`
  - `designationTitle` → `Employee.position` (**not `designationId`!**)
  - `departmentId`, `branchId` → `Employee.departmentId`, `branchId`
  - `employmentType` (`fixed_term` vs `full_time`) → `Employee.employmentType`
  - `joiningDate` → `Employee.joinedAt`, `EmployeeSalaryAssignment.effectiveFrom`, `ShiftRoster.rosterDate`
  - `annualCtc` → `Employee.salary` (as `monthlyCtc = annualCtc/12`) + `EmployeeSalaryAssignment.{ctcAnnual, ctcMonthly}`
  - `kycProfileJson.{pan, uan, bankName, bankAccount, bankIfsc}` → `Employee.*` (`aadhaarMasked` wrongly copied to `Employee.aadhaar`!)
  - `personalDetailsJson.{dateOfBirth, gender, fatherOrSpouseName, presentAddress, permanentAddress, emergencyContactName, emergencyContactRelationship, emergencyContactPhone}` → `Employee.*`
  - `esignSignedAt`, `appointmentLetterNumber`, `appointmentLetterHtml` → `Employee.{appointmentLetterIssuedAt, appointmentLetterNumber}`, `GeneratedLetter` (`appointment_letter`)
- **Child records auto-created:**
  - `User` + `Profile` + `UserRole("employee")` (all 3 flows via `provisionEmployeeUser`)
  - `ShiftRoster` (Flows 2 & 3; **dropped in Flow 1**)
  - `LeaveLedgerEntry` accruals via `LeaveService.synchronizeEmployeeYearlyAccruals` (Flows 2 & 3; **dropped in Flow 1**)
  - `CandidateOnboarding` (Flow 3 creates a brand-new `in_progress` record with `"pending"` tasks if none existed!)
  - `Setting`-backed LMS auto-enrollment (Flow 2 only via `createEmployeeAtomic`; **dropped in Flows 1 & 3**)

### 2. Fields Requiring Duplicate Manual Entry by HR
- **Career Apply → Preboarding / Employee:** `dateOfBirth`, `gender`, `address`, `city`, `state`, `zipCode`, `country`, `coverLetterUrl` (collected in `careers/[id]/apply/page.tsx` → saved in `Setting` `candidate_profile_meta`, never read by `preboarding-bgv.routes.ts` or `convertCandidateToEmployee` → HR must re-enter post-hire!).
- **Offer / Job Posting → Employee:** `managerId` (`JobPosting.hiringManagerId` never copied; doesn't exist on Offer/Preboarding/Onboarding), `shiftId` (not selected in offer/preboarding; defaults to first shift), `attendancePolicyId`, `taxRegime` (hardcoded `"new"` in Flows 2 & 3), `pfEligible`/`esiEligible`/`ptEligible`/`tdsEligible`, `esiNumber`, `pfNumber`, `bankBranch`, `bloodGroup`, `maritalStatus`.
- **Flow 2 (`hr-recruitment`):** `bankName`, `bankBranch`, `employeeCode` (count+1), `salary` (must be fixed from annual → monthly!), and **manual creation of `EmployeeSalaryAssignment`** for payroll!
- **Stage 24:** Manual creation of **`ProbationRecord`** (via legacy API `POST /api/probation`, since UI has no button!).
- **Stage 18:** Manual IT **`AssetAssignment`** allocation.
- **Stage 19:** Manual password reset / credential sharing (because initial password is never emailed!).

### 3. Dropped Fields (Collected Earlier, Silently Discarded on Conversion)
1. **`Setting` (`candidate_profile_meta`):** `firstName`, `lastName`, `gender`, `dateOfBirth`, `address`, `city`, `state`, `zipCode`, `country`, `currentPosition`, `currentSalary`, `resumeFileName`, `coverLetterUrl`, `coverLetterFileName`, `sourceName`, `screeningAnswers`, `acceptedTerms` — **never read by any conversion flow!**
2. **`CandidateOffer` (in Flow 2):** `departmentId`, `designationId`, `branchId`, `ctcStructureJson`, `offerLetterHtml`, `comments`/benefits, `eSignedAt`, `eSignIp`, `approvedBy`, `approvedAt`.
3. **`CandidateOffer` (in Flow 1):** **entire `CandidateOffer` row ignored!** (Salary falls back to `expectedSalary || salaryMin || 0`.)
4. **`PreboardingDocument` (in Flow 3):** **ALL `PreboardingDocument` rows discarded** — zero `CompanyDocument` records created (and uploaded URLs are fake `"uploaded://..."` anyway!).
5. **`PreboardingCase` (in Flow 3):** `maritalStatus`, `bloodGroup`, `city`, `district`, `state`, `postalCode`, `designationId` (only `designationTitle` string stored → `Employee.designationId = null`), `esiNumber`, `pfNumber`, `bankBranch`, `onboardingId` link.
6. **`JobPosting`:** `hiringManagerId` (never copied to `Employee.managerId`), `recruiterId`, `employmentType` (ignored in Flow 2).
7. **`CandidateOnboardingTask` (Flow 2):** `bankName` and `bankBranch` have no regex extraction (always `null` unless passed in `overrides`); `category` overwritten to `"general"` when seeded from template (`recruitment.service.ts` L379).
8. **`Employee.aadhaar` (Flow 3):** Full Aadhaar is never kept; `kyc.aadhaarMasked` (`XXXX-XXXX-1234`) is written into `Employee.aadhaar`.

### 4. Consolidated Missing Approval Gates (Across the 25 Stages)
1. **Stage 1:** `ManpowerRequisition` / `WorkforcePosition` approval workflow completely absent; `POST /job-postings/:id/publish` skips `isApproved` check.
2. **Stage 6:** No Selection approval gate (hiring manager / panel debrief sign-off) before offer creation.
3. **Stage 8:** Offer approval (`POST /offers/:id/approve`) has **no tenant-isolation check (IDOR)**, no check that caller is `approvedBy`/Finance/HR Admin, and is completely bypassed by `PUT /offers/:id` and the UI dropdown.
4. **Stage 9:** No approval check before setting offer status `"sent"`.
5. **Stage 10:** `POST /offers/:id/accept` accepts offers in **any** state (even `draft` or expired `expiresAt`).
6. **Stage 14–15:** `preboarding-bgv.routes.ts` `convert-to-employee` enforces **ZERO gates** (ignores `progressPct`, `readyToJoin`, mandatory docs, KYC, BGV, e-sign). `hr-recruitment` `convert-to-employee` allows any `recruiter`/`manager` to pass `forceConversion: true`.
7. **Stage 17:** Missing `hrm.employees.create` permission and workspace seat/capacity checks on both authoritative conversion endpoints (`hr-recruitment.routes.ts` L1656 and `preboarding-bgv.routes.ts` L450).
8. **Stage 24–25:** No requirement for manager review submission before HR confirmation; no multi-level confirmation approval for senior/key roles.

### 5. Consolidated Missing / Broken Email & In-App Notifications
1. **Stage 1:** No email/in-app alert for posting approval request or approval granted.
2. **Stage 2:** Public `/api/public/jobs/:jobId/apply` and internal `/me/recruitment/.../apply` **never** trigger `jobApplied` email (`hr-email-auto-trigger.middleware.ts` L191 regex only matches `/hr/recruitment/(candidates|applications)`).
3. **Stage 4:** `interviewCreate` middleware reads `d?.candidate?.name` instead of `fullName`.
4. **Stage 5:** `POST /interviews/:id/feedback` & `POST /interviews/:id/scorecard` **never** trigger `interviewStatusUpdate` (middleware checks `PUT`/`PATCH` only, L34–37).
5. **Stage 6:** Zero Selection notifications.
6. **Stage 7:** `offerCreate` email fires prematurely on `POST /offers` **while `status === "draft"`**, and reads wrong property names (`d?.candidate?.name`, `d?.salary`)!
7. **Stage 8:** Zero offer-approval-request or offer-approved notifications.
8. **Stage 9:** No automated offer-release email on status `"sent"` (manual modal only).
9. **Stage 10:** Zero offer-accepted notifications (to HR, hiring manager, IT, or candidate).
10. **Stage 11:** `POST /hr/preboarding/cases` sends **no** portal invitation email to candidate.
11. **Stage 12–13:** Zero alerts to HR when candidate submits personal details or uploads documents.
12. **Stage 14:** Zero rejection email to candidate when HR rejects a document in System B.
13. **Stage 15:** Zero alerts on BGV order, clear, flag, or KYC failure.
14. **Stage 17:** `employeeCreate` middleware (L120) does **NOT** match either `/convert-to-employee` endpoint.
15. **Stage 18:** `POST /hr/assets/:id/assign` sends in-app notification only — **NO email**.
16. **Stage 19:** **NO welcome/credentials email** on any of the 3 conversion endpoints OR `POST /api/(v1/)hr/employees` (only legacy `employees.routes.ts` L410 and `workspace.routes.ts` send `org-user-created`).
17. **Stage 20–22:** Zero notifications for department/manager assignment or induction (missing).
18. **Stage 23:** Zero email/in-app notification on `LMS_AUTO_ENROLLED_ON_HIRE` or `POST /hr/training/employee-trainings`.
19. **Stage 24:** Daily cron sends **in-app** alerts only (NO email to HR/manager).
20. **Stage 25:** Confirmation sends **in-app** alert only (NO confirmation-letter email to employee).

*All findings verified read-only against exact source files without reading any `.env` files.*
