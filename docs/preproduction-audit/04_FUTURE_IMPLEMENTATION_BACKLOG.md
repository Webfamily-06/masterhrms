# MasterHRMS — Future Implementation & Engineering Backlog

**Baseline:** 2026-12-15  
**Target:** Enterprise-grade, multi-tenant HRMS/ERP with Web + Mobile parity  
**Ordering:** Security and data integrity first; module expansion second.

## 1. Delivery principles

1. The backend is the final authority for authentication, tenant context, permission, record scope and entitlement.
2. A hidden sidebar item is not a security control.
3. Every state-changing workflow has a state machine, validation, actor, reason, audit trail and idempotency where retries are possible.
4. Every tenant-owned record is queried through a resolved tenant context. Client-supplied tenant IDs are not authoritative.
5. HR, payroll, finance and employee self-service are distinct authorization domains.
6. A feature is complete only when UI → API → service → database → response → notification / audit is tested.
7. Historical records are immutable where they represent finalized business decisions; corrections are append-only or explicitly versioned.
8. Web and mobile use the same business rules and server permissions.

## 2. P0 — Security and financial integrity

### EPIC P0-01: Payroll authorization hardening

**Code areas:** `server/src/routes/payroll.routes.ts`, `server/src/middleware/auth.ts`, `server/src/middleware/hr-rbac.middleware.ts`, payroll services.

Implement:
- Explicit read/write/approve/disburse permission codes.
- Employee self-service resolution from authenticated `userId → employeeId`, not from literal role names alone.
- Record-scope authorization: own, assigned, team, department, branch, tenant.
- Field-level policies for PAN, Aadhaar, UAN, bank account, salary, tax declarations and payslip details.
- Tenant-owned object lookup before every mutation; never update by global ID alone.
- Separate payroll operator, checker, finance approver and disbursement executor capabilities.

**Acceptance:**
- Employee and custom-role users can read only their own payslips and statutory forms.
- Manager cannot read unrestricted tenant-wide bank/PII/salary data.
- Unassigned employees and other tenants return 403/404 without revealing object existence.
- Explicit DENY always overrides grants, default roles and UI route access.
- Every sensitive view/export/verification action is audit logged.

### EPIC P0-02: Atomic salary and tax workflows

**Code areas:** payroll routes, salary assignment service, tax declaration service, Prisma schema/migrations.

Implement:
- One transaction for prior assignment closure, new assignment creation, salary item creation and Employee Master update.
- Tenant validation for employee, salary structure and components.
- Effective-date overlap/retroactive revision rules.
- Tax proof/declaration state machine and verifier permissions.
- Immutable evidence metadata, rejection reasons and resubmission history.
- Audit before/after snapshots and optimistic concurrency.

**Acceptance:**
- Any failure rolls back the complete salary revision.
- Exactly one current salary assignment exists per employee/date according to policy.
- Historical payroll snapshots are unchanged after a later salary revision.
- Tax proof verification cannot be performed by an employee or unrelated tenant.
- Approved deduction totals reconcile with verified proofs and configured limits.

### EPIC P0-03: Payroll payment state machine

**Target lifecycle:**
`calculated → under_review → approved → finalized → payment_instruction_created → submitted → provider_acknowledged → partially_settled / settled → reconciled`

Implement:
- Maker/checker separation of duties.
- Payment batch and item idempotency keys.
- Provider request IDs and bank response references.
- Partial settlement, failure, return, reversal and retry states.
- No status transition to paid without authoritative provider settlement evidence.
- Bank details masking and restricted export.
- Reconciliation report and immutable payment ledger.

**Acceptance:**
- Repeated dispatch cannot pay an employee twice.
- Timeout/rejected provider response never marks payroll paid.
- Partial failure is visible per employee.
- A maker cannot approve their own payroll/payment unless an explicitly approved exception policy exists.
- A reconciliation export matches the provider's settlement statement.

### EPIC P0-04: Unified authorization and data-scope service

**Code areas:** `auth.ts`, `permission-matcher.ts`, `hr-rbac.middleware.ts`, route guards, role management UI.

Standardize:
`Identity → Tenant → Session → Role Assignment → Explicit DENY → Permission → Record Scope → Entitlement → Action`

Implement:
- Canonical action permissions.
- Explicit grant/deny precedence and expiry.
- Own/assigned/team/department/branch/tenant scopes.
- Resource/action policy helpers with safe defaults.
- Versioned permission/session invalidation.
- Policy evaluation audit for high-risk actions.
- Shared route registry metadata for UI/navigation, while backend remains authoritative.

**Acceptance:**
- All sensitive routes have a documented policy.
- Role changes and explicit DENY are enforced on the next protected request within the agreed SLA.
- Custom roles behave consistently across CMS, API and mobile.
- No role string by itself grants unrelated tenant administration or payroll capabilities.

## 3. P1 — Lifecycle orchestration and core HR operations

### EPIC P1-01: Employee lifecycle orchestrator

Create a canonical lifecycle service that coordinates:
- Candidate conversion and offer acceptance.
- Preboarding and BGV/document verification.
- Employee master creation and employee-code generation.
- User/account provisioning and role assignment.
- Branch/department/designation/manager assignment.
- Attendance, shift, leave and payroll policy assignment.
- Effective-dated transfers, promotions and salary revisions.
- Resignation, termination, clearance, final settlement and access revocation.

Use durable domain events / transactional outbox for side effects. Avoid independent UI pages making partial changes to several domains.

**Acceptance:** Each lifecycle transition is idempotent, auditable and recoverable; no orphan employee/user/assignment records.

### EPIC P1-02: Approval workflow engine

Implement shared approval primitives:
- Sequential and parallel approvers.
- Role, manager-chain and named-user routing.
- Delegation with date windows.
- SLA timers, reminders, escalation and substitute approver.
- Maker-checker / separation of duties.
- Reject, send back, cancel and resubmit.
- Attachment and decision evidence.
- Approval history and immutable event log.

Apply it to leave, attendance regularization, overtime, expenses, employee profile changes, recruitment offers, payroll, finance approvals and asset requests.

### EPIC P1-03: Attendance / Leave / Timesheet / Payroll shared period engine

Implement common:
- Tenant timezone and policy calendar.
- Shift roster and grace windows.
- Offline punch validation and idempotency.
- Regularization workflow.
- Leave reservation/consumption/reversal ledger.
- Holiday, half-day, sandwich and comp-off policy.
- Timesheet approve/reject and period lock.
- Payroll cutoff snapshot and controlled correction.

**Acceptance:** same source-of-truth days/hours feed attendance, leave, timesheets, LOP and payroll; no duplicate deductions or double-counted leave.

### EPIC P1-04: Employee exit and final settlement

Implement:
- Resignation initiation and approval.
- Notice period and early release.
- Knowledge transfer / handover checklist.
- Assets, access cards and system account clearance.
- Loans/advances/expenses/leave encashment reconciliation.
- Final payroll computation and checker approval.
- Document and statutory certificate generation.
- Effective access revocation and legal retention policy.

## 4. P1 — Shared applications

### Chat
- Conversation participant/resource policy helper.
- Attachment download authorization.
- Message edit/delete windows and audit.
- Group ownership, membership and invite-token state machine.
- Meeting/call participant authorization.
- Moderation/report workflow and tenant boundary tests.
- Message delivery/read idempotency and realtime reconnect tests.

### Todo and Gantt
- Canonical task model and status machine.
- Assignee, owner, watcher and team scope.
- Dependency graph cycle detection.
- Effective start/end date rules and timezone.
- Checklist/comment/share permission.
- Activity trail and notification outbox.
- Same data source for list, Kanban, Gantt, timeline and mobile.

### Mail / Email
- Explicit mail-send/read/manage permissions.
- Per-user or tenant mailbox identity and safe credential vault.
- Recipient and attachment policy, quota, anti-spam and rate limits.
- HTML escaping/sanitization and safe template preview.
- Delivery, bounce and retry tracking.
- Audit of external send and mailbox changes.

### Calendar
- Event owner/attendee/resource permissions.
- Recurrence exception handling.
- Event sharing/revocation.
- Booking token expiry/replay prevention.
- Meeting room capacity and conflict management.
- Reminder outbox and duplicate prevention.
- ICS export restricted to visible events.

## 5. P1 — Business modules

### Projects
- Project-level membership/role model.
- Task, sprint, milestone and Gantt scopes.
- Files, notes, comments and activity trail.
- Kanban/pipeline state management permissions.
- Invoice generation and accounting integration.
- Idempotent task and milestone mutation.

### CRM
- Lead capture, qualification, assignment and conversion.
- Deal pipeline and stage transition rules.
- Proposal versioning, send, acceptance/rejection and token expiry.
- Contact/company ownership and team visibility.
- CRM-to-project, CRM-to-invoice and sales-ledger integration.
- Public proposal route token hardening.

### Finance / POS / Inventory / Procurement
- Immutable double-entry ledger and controlled journal reversal.
- Invoice/payment/reconciliation workflow.
- Purchase order → goods receipt → vendor bill → payment.
- Stock movement ledger and idempotent transfer.
- Approval policies and fiscal-period close.
- Module entitlement and action permissions per endpoint.

## 6. P1 — Mobile platform parity

- Required vs optional bootstrap dependency manifest; fail closed on missing identity, tenant, permission or entitlement data.
- Server-authoritative permission refresh and session revocation.
- Native upload/download, safe file preview and offline queue.
- Idempotent offline attendance punch and conflict resolver.
- Push token lifecycle, device registry and notification deep-link policy.
- Version enforcement and subscription transitions.
- SecureStore only for credentials; no credential downgrade to AsyncStorage.
- Cross-platform shared test fixtures and contract tests.

## 7. P1/P2 — Engineering quality platform

### CI / quality gates
- Pull request CI for lint, CMS/server/mobile typecheck, build, unit and integration suites.
- Prisma schema validation and migration drift check.
- Route/permission/entitlement registry integrity.
- Playwright authenticated E2E against ephemeral QA tenants.
- DAST baseline and dependency/secret scan.
- SBOM generation and release artefact provenance.
- No merge when P0 security tests fail.

### Observability
- Structured logs with request/correlation ID, tenant ID and actor ID; never log bearer tokens, credentials or statutory PII.
- Error monitoring by route and tenant, redacted payloads.
- Outbox depth, failed notification, payment settlement, payroll duration and attendance sync metrics.
- Audit event search and tamper detection.
- SLOs for login, core dashboard, employee search, chat, payroll calculation and mobile bootstrap.

### Performance
- Cursor/offset pagination standard.
- Query plan review and tenant-prefixed indexes.
- Avoid N+1 and unbounded includes.
- Cache key tenant/user/permission version safety.
- Load-test plans with concurrency/volume ceilings.
- Queue backpressure and per-tenant fairness.

## 8. Suggested delivery sequence

| Wave | Focus | Exit condition |
|---|---|---|
| Wave 0 | Freeze new high-risk feature work; P0 payroll access/payment | P0 test matrix green |
| Wave 1 | Unified auth/record scope | Critical route policy matrix complete |
| Wave 2 | Employee lifecycle + approval engine | Lifecycle transitions atomic and auditable |
| Wave 3 | Attendance/leave/timesheet/payroll shared period engine | Reconciliation tests green |
| Wave 4 | Chat/Todo/Mail/Calendar/Projects/CRM hardening | Resource ownership + cross-tenant tests green |
| Wave 5 | Mobile bootstrap/parity | Native QA and offline replay tests green |
| Wave 6 | CI, DAST, performance and release certification | Release gate evidence complete |

Do not assign calendar estimates until each epic has an owner, dependency map, acceptance criteria and environment assumptions.

## 9. Non-goals until the foundation is stable

- Adding more dashboards just to increase screen count.
- Introducing a second permission engine for mobile.
- Rewriting working services before policy and tests are understood.
- Replacing immutable ledgers with mutable summary fields.
- Granting admin access based only on role labels or UI visibility.
- Treating static source scans or mocked tests as production security evidence.
