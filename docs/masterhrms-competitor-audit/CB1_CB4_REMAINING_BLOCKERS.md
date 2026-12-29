# MASTERHRMS — Combined Sprint CB-1 + CB-4 Remaining Blockers & Production Gates

**Updated:** 2026-12-29  
**Scope:** Remaining non-code gates for the five FIX items whose code-only work completed in Sprint CB-1 + CB-4.

| FIX ID | GAP ID | Code-Only Scope | Remaining Blocker / Gate | Required Next Action (Needs Separate Approval) |
|---|---|---|---|---|
| **`FIX-068`** | `GAP-060` | **COMPLETE & VERIFIED** (all 5 raw `new Map()` stores replaced; immediate revocation wired; honest `process_local_bounded` telemetry) | **Infrastructure Provisioning:** Managed Upstash Redis (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) & external cron trigger worker | Provision managed Redis in production hosting env so `security-cache.ts` flips automatically from `process_local_bounded` to `distributed_redis` across serverless/multi-instance nodes. |
| **`FIX-053`** | `GAP-045` | **COMPLETE & VERIFIED** (hardcoded Sunday-only loops removed from `biometric-reconcile.cron.ts`; canonical `working-days.ts` wired with timezone & holiday support) | **Database Migration + Shift Rotation Engine:** Prepared Batch 2 migration `20261229050000_fix053_shift_rotation_canonical_working_days` | Satisfy Phase 4 Backup/PITR Gate (`pg_dump` or Supabase Pro), approve Batch 2 production DDL, then execute `Batch DB-APP-2` to build `ShiftRotationPattern` CRUD, auto-roster cron, and canonical working-days UI. |
| **`FIX-039`** | `GAP-035` | **COMPLETE & VERIFIED** (`Resume` & `Photograph` categories + magic-byte/MIME/ownership/cross-tenant upload validation live across Server & CMS) | **Database Migration + Dossier CRUD/UI:** Prepared Batch 1 migration `20261229040000_fix039_employee_education_experience` | Satisfy Phase 4 Backup/PITR Gate, approve Batch 1 production DDL, then execute `Batch DB-APP-1` to build `EmployeeEducation` & `EmployeeExperience` CRUD APIs and Employee 360 tabs. |
| **`FIX-062`** | `GAP-054` | **COMPLETE & VERIFIED** (read-only privacy-safe ATS rehire warning wired across Recruitment API & CMS candidate list/kanban/detail) | **Database Migration + Multi-Stage Exit Workflow:** Prepared Batch 2 migration `20261229070000_fix062_resignation_multistage_notice_rehire` | Satisfy Phase 4 Backup/PITR Gate, approve Batch 2 production DDL, then execute `Batch DB-APP-2` to wire sequential Manager → HR resignation approval and `Designation`/`Employee.noticePeriodDays` auto-calculation. |
| **`FIX-071`** | `GAP-063` | **COMPLETE & VERIFIED** (canonical backend parity endpoints added; all 9 active CMS callers migrated off legacy routes; zero deletions; `PaydeskPayrollService.runAutopilotTickForAllTenants()` intact) | **Telemetry Verification & Separate Deletion Approval PR:** Confirm 0 hits on deprecated legacy routes (`/api/payroll`, `/api/payroll/suite`, `/api/assets`, `/api/training`) | Deploy migrated CMS + Server, monitor RFC-8594 `Deprecation: true` logs for zero legacy traffic, then submit a separately approved cleanup PR to retire duplicate routers, `google-leads.routes.ts`, and verified dead pages. |

---

## Safety & Compliance Confirmation

- **Database Schema / Production Data:** Untouched (`0` DDL executed, `0` schema edits in CB-1 + CB-4).
- **Production Secrets / Env Vars / Redis / Paid Vendors:** Untouched (`0` changes).
- **Legacy Routes & CMS Pages:** `100%` preserved (`0` routes or pages deleted).
- **Payroll Automation Cron:** `PaydeskPayrollService.runAutopilotTickForAllTenants()` verified present and wired.
- **Distributed State Honesty:** When Redis is not configured, `security-cache.ts`, `login-protection.ts`, `pqc-crypto.ts`, and `auth.ts` explicitly report `backend: "in_memory_bounded"`, `isDistributed: false`, `scope: "process_local_bounded"`.
