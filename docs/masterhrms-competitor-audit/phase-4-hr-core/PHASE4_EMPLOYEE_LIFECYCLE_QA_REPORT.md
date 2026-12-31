# PHASE 4 — EMPLOYEE LIFECYCLE, APPROVALS & HR CONFIG QA REPORT (HR-01, HR-07, HR-09 Web)

**Date:** 31 December 2026  
**Modules Covered:** `HR-01` Employee Lifecycle Management, `HR-07` Employee Requests & HR Approvals, `HR-09` HR Configuration & System ID  
**Test Suites Executed:**
- `server/src/tests/phase4-hr01-hr07-hr09-lifecycle-approvals.test.ts` — **37 / 37 PASS**
- `CMS/src/tests/phase4-hr01-hr07-hr09-lifecycle-approvals.test.ts` — **25 / 25 PASS**
- `server/src/tests/phase4-cross-module-integration.test.ts` — **12 / 12 PASS**
- `tests/e2e/phase4-hr-core.spec.ts` (Tests 1, 2, 7 on Desktop Chromium & Mobile iPhone SE) — **PASS**

## Findings Verified (18 / 18)

| Finding ID | Module | Severity | Description | Verification Status | Test Evidence |
|---|---|---|---|---|---|
| `P4-HR01-001` | HR-01 | **P0** | Employee bulk import mass-assignment privilege escalation & subscription seat-quota bypass | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-002` | HR-01 | **P1** | Transfer circular reporting hierarchy bypass, cross-tenant FK injection, null oldManagerId & immediate future-dated transfer mutation | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-003` | HR-01 | **P1** | Incomplete resignation/termination/offboarding finalization leaves employees active or sessions/roles/permissionVersion unrevoked & FnF re-settlement unchecked | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-004` | HR-01 | **P1** | Legacy PUT /api/employees/:id wipes departmentId/managerId on partial updates, desyncs User.email & lacks banking/statutory RBAC | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-005` | HR-01 | **P1** | 12x annual vs monthly salary mismatch in Create Employee Wizard payslip preview vs submission | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-006` | HR-01 | **P1** | Exit Intelligence form fails 400 on 'not_eligible' vs 'ineligible' & drops employeeExitId/lastWorkingDay | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-007` | HR-01 | **P1** | Promotions null previousSalary, skip EmployeeSalaryAssignment, mutate future promotions immediately & unscheduled future lifecycle runners | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-008` | HR-01 | **P2** | PUT /hr/employees/:id bypasses strong password policy & session revocation, returns 400 on duplicates, misses tenant_admin sensitive write & round-trips masked PII | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-009` | HR-01 | **P2** | Employee bulk-status/bulk-delete missing audit logs, self-deactivation guard & reactivation quota check; directory KPI double-count & unconfirmed Deactivate button | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-010` | HR-01 | **P2** | Unaudited hard-deletes on finalized lifecycle records, dead Filters buttons, missing transfer/promo fields, boomerang rehire stub, probation UI bindings/test fallback & offboarding duplicate-exit/insensitive search | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR01-011` | HR-01 | **P3** | Bulk Import demo CSV annual-salary unit confusion & 20-row inline error-fixer table cap | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR07-001` | HR-07 | **P0** | Arbitrary approval, self-approval & cross-user withdraw/delegate bypass in WorkflowService approval endpoints | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR07-002` | HR-07 | **P1** | Unified Approvals Center bypasses WorkflowService/Outbox, drops ExpenseClaim/EmployeeExit, overwrites finalized records, lacks SoD/status/lock guards & UI action mismatches | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR07-003` | HR-07 | **P1** | WorkflowOutboxConsumerService drops AttendanceRegularization & EmployeeChangeRequest, omits LeaveLedgerEntry DEBIT/attendance sync & exit checklist seeding | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR07-004` | HR-07 | **P1** | Profile Change Requests: double-approval race, hardcoded canViewSensitive=true PII leak, stubbed proof check, multi-step workflow desync & Profile/phone sync gaps | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR07-005` | HR-07 | **P1** | Creating a second workflow for the same entityType crashes with 500 P2002 + unconfirmed workflow delete in UI | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR09-001` | HR-09 | **P1** | System ID config broken round-trip (locationPrefix:''), dead 'AUTO' prefix, non-atomic 6-key save, missing /hr/settings UI & first-time counter race | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |
| `P4-HR09-002` | HR-09 | **P2** | Dual conflicting working_days schemas inside /hr/settings silently desynchronize + swallowed API errors in working-days-tab & services-tab | `VERIFIED` | PASS (Server: phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 25/25; E2E: phase4-hr-core 14/14) |

## Key Behavioral Proof Points
- **Workflow SoD & Delegation (`P4-HR07-001`):** Self-approval rejected `403 SELF_APPROVAL_FORBIDDEN`, unauthorized peer approval rejected `403 APPROVER_UNAUTHORIZED`, cross-tenant delegate rejected `400 DELEGATE_NOT_IN_TENANT`, and valid delegation persisted to `payloadJson._delegations` and surfaced in `GET /me/approvals`.
- **Bulk Import Security & Seat Capacity (`P4-HR01-001`):** Unauthorized `userRole`/`workspaceRole`/`roleId` escalation blocked `403 ROLE_ESCALATION_FORBIDDEN`, `lockWorkspaceCapacity` enforced atomically, and partial failures reported cleanly (`207`).
- **Complete Offboarding & FnF Revocation (`P4-HR01-003`):** Resignation/Termination/FnF finalization revokes sessions, deletes `userRole` & `userRoleAssignment`, increments `User.permissionVersion`, invalidates auth cache, blocks FnF re-settlement (`409 FNF_ALREADY_SETTLED`), and passes `req.user?.userId || req.user?.id` to `RelievingLetterService`.
- **Employee System ID & Working Days (`P4-HR09-001`, `P4-HR09-002`):** `AUTO`/`NONE` location prefixes round-trip safely, sequence allocation uses `pg_advisory_xact_lock`, new `System ID` settings tab ships with `>= 44px` targets & `16px` inputs, and Working Days dual schemas converge bidirectionally.
