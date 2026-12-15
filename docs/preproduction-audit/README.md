# MasterHRMS — Pre-Production Audit Pack

**Audit date:** 2026-12-15  
**Repository:** Webfamily-06/masterhrms  
**Branch reviewed:** main  
**Audit branch:** audit/masterhrms-preproduction-2026-12-15  
**Review type:** source-level architecture, workflow, authorization, test-inventory and release-readiness review  
**Status:** NOT A PENETRATION-TEST CERTIFICATE; runtime test execution remains pending.

## Pack contents

1. `01_EXECUTIVE_AUDIT_REPORT.md` — overall findings and source evidence.
2. `02_TEST_CASE_REGISTER.md` — test cases by persona, lifecycle and module.
3. `03_SECURITY_AND_PENTEST_PLAN.md` — authorized, non-destructive test plan and candidate vulnerabilities.
4. `04_FUTURE_IMPLEMENTATION_BACKLOG.md` — ordered engineering backlog.
5. `05_PRODUCTION_RELEASE_CHECKLIST.md` — release gates and evidence requirements.
6. `06_TEST_EXECUTION_TEMPLATE.csv` — execution evidence template.

## Important status semantics

- **SOURCE-FINDING:** code inspection shows an implementation pattern or candidate defect.
- **TEST-DEFINED:** a test exists in source; it has not thereby passed.
- **EXECUTION-NOT-EVIDENCED:** no current execution result was available in this review.
- **RUNTIME-VERIFIED:** requires actual environment execution and recorded request/response, screenshot, trace or database evidence.
- **CONFIRMED VULNERABILITY:** reserved for a reproducible exploit on an authorized test environment. No live exploit was performed in this review.

## Evidence boundary

This pack is based on the repository tree, selected source files, audit documents and test specifications available on 2026-12-15. No production login, live customer-data access, authenticated browser session, live DB mutation, active scanner, destructive request, load test, or payment transaction was performed. The connected browser surface exposed tab reading only; no interactive Playwright / Chrome DevTools execution surface was available in this session. No claim of passed penetration testing or full end-to-end certification is made.
# MasterHRMS — Senior Engineering Audit & Pre-Production Report

**Audit date:** 2026-12-15  
**Repository:** [Webfamily-06/masterhrms](https://github.com/Webfamily-06/masterhrms)  
**Branch reviewed:** `main`  
**Audit branch:** `audit/masterhrms-preproduction-2026-12-15`  
**Architecture:** Next.js / React CMS, Express API, Prisma, PostgreSQL, Expo / React Native mobile  
**Review status:** Source review completed for critical paths; broad runtime and security execution pending.

---

## 1. Executive conclusion

MasterHRMS has a wide application surface and substantial existing architecture. The repository tree currently enumerates **9,842 files**, including **624 workspace page routes**, **184 backend route files**, and **110 mobile route/layout candidates** in the scanned paths. The repository also contains **282 files matching a test/spec filename pattern**; this includes generated `server/dist` copies and must not be interpreted as 282 unique, active tests.

There are useful tests for critical workflows, RBAC, tenant isolation, mobile approvals, security foundations, backup/restore, projects and payroll UI. However, a large test inventory is not equivalent to a fully tested application. Several Playwright specs conditionally skip if QA credentials are absent, some use locally mocked JWT payloads, and unit tests mock Prisma/authentication. These tests serve different purposes and must not be conflated.

**Release recommendation: HOLD production certification until the P0 authorization/data exposure candidates are resolved and authenticated multi-role runtime evidence is recorded.** This is a conservative source-review recommendation, not a claim that an exploit has been demonstrated.

## 2. Scope and exclusions

### Reviewed

- Super Admin, tenant/workspace, HR and employee role architecture.
- Authentication middleware, tenant binding, permission matcher, role/permission models and entitlement resolver.
- Employee directory/create/update and login-account routes.
- Attendance, leave and payroll route/service implementations.
- CRM and Projects routes.
- Chat, Todo, Calendar, Email, Timesheets and Mobile Superapp router middleware.
- Common bootstrap orchestrator and mobile API client.
- Navigation registries, route guards and entitlement resolver.
- Existing test specs, package scripts, E2E config and GitHub Actions workflow inventory.
- Existing architecture / route reconciliation / permission mapping reports.

### Not performed

- No live production authentication or data access.
- No real customer or employee records accessed.
- No active vulnerability scanning or exploit attempts.
- No destructive API tests, password reset, payment, payroll payment or tenant mutation.
- No live database transaction verification.
- No browser-driven Playwright execution or Chrome DevTools network/console capture.
- No mobile-device execution, load test or external infrastructure scan.
- No independent compliance/legal certification.

## 3. Architecture and coverage inventory

| Surface | Repository evidence | Review interpretation |
|---|---:|---|
| Git tracked tree | 9,842 files | Scope is large; not every file individually reviewed |
| CMS workspace page routes | 624 | Generated from current tree path scan |
| Backend route files | 184 | Domain router count from current tree |
| Mobile app route/layout candidates | 110 | Path pattern scan; not 110 verified screens |
| Test/spec filename matches | 282 | Includes generated dist copies and unrelated skill tests |
| Playwright E2E specs | 6 in `tests/e2e` | Requires separate execution evidence |
| GitHub Actions workflows | 2 | Both are narrow Archiver verification workflows, not a complete app quality gate |

Root package scripts include `test:e2e`, `test:server`, `typecheck:all`, `build:all` and `validate:routes`. The Playwright E2E config uses QA environment variables and defaults to localhost. The repository has only two checked-in Actions workflows under `.github/workflows` at the time of the tree scan. A full branch-protection / release pipeline was not proven by these files.

## 4. Critical source findings

### F-001 — Payroll employee endpoint returns sensitive tenant-wide records without route-level payroll authorization

**Severity:** P0 / Critical candidate  
**Source:** `server/src/routes/payroll.routes.ts`, `GET /employees` (around line 677).

The endpoint uses authentication and tenant filtering, but no explicit payroll permission middleware is attached. Its mapped response includes PAN, Aadhaar, UAN, bank details, salary/CTC, tax regime and latest declaration. Tenant scoping prevents cross-tenant retrieval but does not establish the caller's payroll privilege or permitted employee scope.

**Required fix:** explicit `payroll.employee.read` / field-level PII permissions, employee/team/department/tenant record-scope resolution, and centralized response projection/masking. Test custom roles that are not named `employee`, manager scope, deny overrides and cross-tenant IDs.

### F-002 — Payroll self-service isolation relies on literal role-name tests

**Severity:** P0 / Critical candidate  
**Source:** `server/src/routes/payroll.routes.ts`, `GET /payslips`, `GET /payslips/:id`, Form 16 path.

Self-only branches detect a literal `employee` role with allowlisted elevated roles. Custom employee roles, multiple-role users, and users with workspace-role assignments require explicit tests. Access must be determined from resolved employee identity and permissions, not only role-string combinations.

**Required fix:** resolve employee record from authenticated user; enforce own-record policy unless explicit payroll read scope is granted; add object-level authorization to every payslip and tax form lookup.

### F-003 — Salary assignment mutation is not visibly protected by a payroll permission

**Severity:** P0 / Critical candidate  
**Source:** `server/src/routes/payroll.routes.ts`, `POST /salary-assignments` (around line 757).

The handler is authenticated and obtains tenant context, but it performs assignment deactivation, assignment creation, item creation and Employee salary update. No explicit payroll salary-assignment permission is attached at the route. The operations are separate writes in the inspected handler rather than one encompassing transaction. The employee and structure lookups also need authoritative tenant validation before writes.

**Required fix:** `payroll.salary.assign`, tenant-scoped employee and structure resolution, one database transaction, effective-date/overlap checks, optimistic concurrency and an immutable salary revision audit.

### F-004 — Tax declaration proof verification and declaration status mutation are authentication-only in inspected route declarations

**Severity:** P0 / Critical candidate  
**Source:** `server/src/routes/payroll.routes.ts`, PATCH proof status and PATCH declaration status (around lines 1209 and 1262).

The handlers locate proof/declaration by ID and update the record without an explicit HR/payroll verification permission in the route. Tenant boundary and approver authority must be checked before update; proof and declaration linkage should be resolved with tenant ownership.

**Required fix:** `payroll.tax.proof.verify`, `payroll.tax.declaration.verify`, tenant/record ownership, approved-amount limits, state transitions, transaction, audit and maker-checker if policy requires it.

### F-005 — Bank disbursement endpoint can mark a payroll run paid before proven provider settlement

**Severity:** P0 / Critical candidate  
**Source:** `server/src/routes/payroll.routes.ts`, `POST /:id/disburse-bank` (around line 2547).

The inspected handler sets run status to completed/paid in a database transaction. The inspected code does not show a dedicated disbursement approval gate or provider settlement confirmation before marking paid.

**Required fix:** payment-instruction state machine, explicit maker/checker permission, idempotency, provider request reference, provider acknowledgement, settlement reconciliation and failure/return/reversal path. A request dispatch must never be treated as proof of settlement.

### F-006 — Payroll read/write authorization differs across endpoints

**Severity:** P1 / High  
**Source:** `payroll.routes.ts`, `hr-rbac.middleware.ts`.

Some salary component and salary structure routes use `requireHrOrAdmin`; other employee, declaration, proof, statutory and salary-assignment handlers use `requireAuth`; payroll run routes use role checks. This creates different authorization policies for the same sensitive domain.

**Required fix:** one canonical payroll authorization policy, per-action permission codes, per-record scope and explicit deny precedence. Maintain distinct policies for employee ESS, HR operations, payroll operations, finance approval and tenant administration.

### F-007 — Leave and attendance use role-derived authority rather than consistently using permission + data scope

**Severity:** P1 / High  
**Source:** `leave.routes.ts`, `leave.service.ts`, `attendance.routes.ts`, `hr-rbac.middleware.ts`.

Leave uses `LeaveService.isElevatedHrUser(roles)`; attendance contains direct role allowlists for regularization/reconciliation. Several paths implement self/manager logic, which is useful, but the same policy should be centralized and deny overrides/data scope should be consistently checked.

**Required fix:** `attendance.read.own/team/department`, `attendance.regularize`, `attendance.reconcile`, `leave.approve`, `leave.policy.manage`; authoritative scope resolver; delegated approver and acting-approver audit.

### F-008 — Employee PII read and employee management routes require full policy audit

**Severity:** P1 / High  
**Source:** `employees.routes.ts`.

Employee list applies PII masking helper and tenant filters. Create/edit use permission codes; delete, department operations, reset-2FA, login-account, set-password and bulk import use role middleware. Single-record reads depend on masking and tenant filtering. The mix needs validation for custom roles, denied permissions, field-level visibility and direct-object access.

**Required fix:** unify directory read, PII fields, compensation fields, lifecycle changes and account-admin actions into explicit actions/scopes.

### F-009 — Project routes have route-level core entitlement, but permission coverage varies

**Severity:** P1 / High  
**Source:** `projects.routes.ts`.

The router has router-level authentication, tenant resolution and core module entitlement. Some project and task CRUD handlers use explicit permissions; other routes such as Kanban/pipeline state, templates, task/member and team operations rely primarily on authentication. Each operation requires action-level policy and project membership scope review.

**Required fix:** route/action matrix for project view/create/edit/delete, task assign/update, member invite/remove, file download, invoice generation and team administration. Test employee/project-member boundaries and object ownership.

### F-010 — Chat / Todo / Calendar / Email have router-level auth, but object/action policies need deeper review

**Severity:** P1 / High candidate  
**Source:** `chat.routes.ts`, `todos.routes.ts`, `calendar.routes.ts`, `email.routes.ts`.

The initial route scan made these look unguarded, but the current source confirms router-level `use(requireAuth, resolveTenantContext)` in each applicable router (Calendar has an intentional public booking block mounted before its authenticated router guard). They are **not** to be reported as unauthenticated simply because the endpoint line does not repeat `requireAuth`.

Remaining review needs:
- Chat: attachment download, message edit/delete, group membership/role/ownership, invites, call/meeting signalling and participant authorization.
- Todo: assignee visibility, update/delete, checklist, comments, share, category management, tenant/team data scope.
- Calendar: public booking token safety, event ownership, sharing/revocation, room provisioning, booking administration, reminder processing and ICS export scope.
- Email: `POST /send` currently sends to a caller-supplied recipient list after auth and tenant context; explicit email-send permission, recipient policy, anti-abuse quotas, HTML escaping/sanitization, audit and rate limits need validation.

### F-011 — Timesheet routes have router-level auth and tenant resolution but approval/scope need review

**Severity:** P1 / High candidate  
**Source:** `timesheets.routes.ts`.

The router uses auth and tenant resolution. It has an `isHrOrAdminUser` helper in selected operations. Lock-period, payroll summary, approve/reject and update/delete need proof that each operation enforces proper approver authority, employee ownership/team scope and period lock semantics.

### F-012 — Frontend direct-route and portal policy must be reconciled against backend policy

**Severity:** P1 / High  
**Source:** `route-guards.ts`, `permissions.ts`, `navigation-resolver.ts`, `WorkspaceShell.tsx`.

Current source includes dedicated route-guard logic and explicit deny support. Older audit reports contain historical issues that may have been corrected; they must not automatically be treated as current. Re-run the current route integrity script and compare every route's portal, action permissions and entitlement to backend API policy. Test direct URLs, stale tabs, cached profiles and mobile deep links.

### F-013 — Mobile bootstrap allows partial request success to proceed to ready

**Severity:** P1 / High candidate  
**Source:** `mobile-app/common-flows/bootstrap/bootstrap-orchestrator.ts`.

Three requests use `Promise.allSettled`: common bootstrap, auth/me and mobile bootstrap. The current logic returns ready whenever it has not observed a recognized block or all-three-failure case, even if an essential authorization/tenant manifest request failed. This requires a dependency matrix and fail-closed handling for identity, tenant, permissions and entitlement manifests.

### F-014 — Test coverage is not release certification

**Severity:** P1 / High  
**Evidence:** `tests/e2e/*`, `playwright.e2e.config.ts`, `server/src/tests/*`, root package scripts and `.github/workflows`.

Useful E2E specs exist, but the critical workflow suite can skip tests if QA identity variables are absent. Payroll and project UI suites create mock JWTs. Their results should be counted as UI/DOM evidence only unless they use real authentication and backend data. Unit tests with mocked Prisma are not live tenant-isolation proof.

The tree scan found only two GitHub Actions workflow YAML files, both Archiver-specific. Add a complete CI release gate that runs schema checks, server/CMS/mobile typechecks, unit/integration suites, route registry integrity and authenticated Playwright suites against isolated QA infrastructure.

## 5. Positive implementation evidence

- Shared auth middleware checks a database device session, revocation and expiration.
- Host/JWT tenant binding code exists.
- Explicit deny matching exists in the authorization foundation.
- Entitlement resolver covers core modules, parent modules and tenant add-ons.
- Super Admin tenant routes are consistently decorated with authentication / Super Admin checks in the inspected router.
- Chat, Todo, Calendar, Email, Timesheets and Mobile Superapp have router-level auth/tenant context middleware.
- CRM and Projects have module entitlement gates.
- Leave service includes tenant-scoped lookup and ledger/balance operations.
- Backup/restore security tests cover encryption, tenant AAD, tamper detection and path traversal.
- Security foundation tests cover credential encryption, SSRF outbound URL checks, HMAC and HTML sanitization.
- Mobile Superapp tests cover offline-punch idempotency, GPS bounds, push-token vault, approvals and tenant isolation.
- Playwright specs exist for Super Admin/tenant/HR/employee flows, Chat, Leave, Todo/Gantt, role/add-on and project/payroll UI.

## 6. Priority decision

| Priority | Action | Release gate |
|---|---|---|
| P0 | Payroll employee/ESS data access and object-level authorization | Block release |
| P0 | Salary assignment and tax-proof/declaration mutations | Block release |
| P0 | Bank payout state machine and settlement proof | Block release |
| P1 | Unified RBAC and record scopes across HRM/leave/attendance/timesheets/projects | Must complete before enterprise rollout |
| P1 | Email send anti-abuse and content safety; Chat/Todo/Calendar object-level auth | Must complete before general customer rollout |
| P1 | Mobile fail-closed bootstrap and permission refresh | Must complete before mobile release |
| P1 | CI pipeline and authenticated E2E evidence | Must complete before certification |
| P2 | Route registry / breadcrumb / mobile parity drift automation | Release quality improvement |
| P2 | Performance and accessibility baselines | Before scale rollout |

## 7. Source links

- [auth.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/middleware/auth.ts)
- [hr-rbac.middleware.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/middleware/hr-rbac.middleware.ts)
- [payroll.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/payroll.routes.ts)
- [employees.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/employees.routes.ts)
- [leave.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/leave.routes.ts)
- [attendance.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/attendance.routes.ts)
- [chat.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/chat.routes.ts)
- [todos.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/todos.routes.ts)
- [calendar.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/calendar.routes.ts)
- [email.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/email.routes.ts)
- [timesheets.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/timesheets.routes.ts)
- [mobile-superapp.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/mobile-superapp.routes.ts)
- [projects.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/projects.routes.ts)
- [crm.routes.ts](https://github.com/Webfamily-06/masterhrms/blob/main/server/src/routes/crm.routes.ts)
- [bootstrap-orchestrator.ts](https://github.com/Webfamily-06/masterhrms/blob/main/mobile-app/common-flows/bootstrap/bootstrap-orchestrator.ts)
- [critical workflows E2E](https://github.com/Webfamily-06/masterhrms/blob/main/tests/e2e/masterhrms-critical-workflows.spec.ts)
- [enterprise navigation/RBAC E2E](https://github.com/Webfamily-06/masterhrms/blob/main/tests/e2e/enterprise-nav-rbac-addons.spec.ts)
- [payroll E2E](https://github.com/Webfamily-06/masterhrms/blob/main/tests/e2e/paydesk-complete-payroll-suite.spec.ts)
- [project E2E](https://github.com/Webfamily-06/masterhrms/blob/main/tests/e2e/project-flow-complete-suite.spec.ts)
