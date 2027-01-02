# MasterHRMS Phase 7 — RBAC Permission Mapping

| Module | Route Guard | Non-Admin Self-Service Scope | Admin / HR / Specialist Scope |
|---|---|---|---|
| EXT-01 Recruitment | `requireRecruiterOrHrGuard` | `GET /jobs`, `GET/POST /referrals` | Full ATS / candidate pipeline / conversion (`hrm.recruitment`) |
| EXT-02 Offboarding | `requireHrOrAdmin` | Own exit/alumni via `/me/*` | Full exit/clearance/F&F settlement (`hrm.offboarding`) |
| EXT-03 LMS/Training | `requireHrAdminGuard` + `isLmsAdminOrInstructor` | Self-enroll, own progress, own certificate (IDOR fixed) | Course/assessment CRUD, certifications, cohort enrollment |
| EXT-04 OKR/Perf | `requireAuth` + `requireAddon("okr-performance")` | Own OKRs & check-ins | Cycle/review administration |
| EXT-05 Succession/AI | `requireAddon("succession-skills")` + `requireHrOrAdmin` | `/me/career-skills/my-profile` | Competency/critical role/nomination CRUD |
| EXT-06 Benefits/EWA | `requireAddon("benefits-admin"|"earned-wage-access")` | Self-enroll, claims, EWA drawdown | Plan creation, claim review, ESOP grants, EWA policy/action |
| EXT-07 Engagement/Certs | `requireAuth` + `assertHR(isHRAwardAuthorized)` | Kudos/wall/polls via `/me/*` | Branding, signatories, template publish/assign |
| EXT-08 POSH/Statutory | `requirePoshAdmin` / `requirePayrollFinanceGuard` | Confidential complaint filing (`/me/posh`) | ICC members, Sec 16 redacted cases, EPF/ESIC/Form 16/24Q |
| EXT-09 Workflows | `requireAuth` + `PlanGuard` | Approver inbox | DAG builder & automation rules |
| EXT-10 Reports/WA Bot | `REPORT_ROLES` + `requireWaAdmin` | `/me/whatsapp-bot` | Role-matrix reports & bot config/simulation |
