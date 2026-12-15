# MasterHRMS — Test Case Register

**Date:** 2026-12-15  
**Purpose:** Pre-production acceptance, regression, authorization and workflow testing.  
**Execution status:** All cases below are proposed or source-linked cases. Unless explicitly marked as existing test code, no runtime pass is implied.

## Execution states

| Code | Meaning |
|---|---|
| NOT-RUN | Not executed in the target QA environment |
| PASS | Executed with evidence; expected result achieved |
| FAIL | Executed and actual result differs from expected |
| BLOCKED | Environment, credentials, seed data or dependency unavailable |
| SOURCE-FINDING | Code review identified a candidate issue requiring a runtime proof |
| TEST-DEFINED | A repository test defines a scenario; not proof that it has passed |

## Test data rules

Use a disposable QA environment with at least two isolated tenants (Tenant A and Tenant B), one Super Admin, Tenant A Owner, Tenant A HR Admin, Tenant A HR Manager, Department Manager, Payroll Officer, Finance Approver, two employees, a custom-role employee, a customer/client and a vendor. Use synthetic employee PII and bank data only. Ensure all users belong to explicitly provisioned tenants and roles.

Test credentials must be provided using CI secrets / environment variables; never hardcode credentials in a committed test or report. Do not use production payroll records or payment rails.

---

## A. Authentication, account and workspace lifecycle

| ID | Priority | Persona | Preconditions / Action | Expected result | Area |
|---|---|---|---|---|---|
| AUTH-001 | P0 | All | Sign in with valid account, correct tenant host | Valid session; resolved tenant matches host | Auth |
| AUTH-002 | P0 | All | Sign in with invalid password repeatedly | Rate limit / lockout; no account enumeration | Auth |
| AUTH-003 | P0 | All | Attempt API call without token | 401; no side effects | Auth |
| AUTH-004 | P0 | All | Revoke device session, replay old token | 401 SESSION_REVOKED | Auth |
| AUTH-005 | P0 | All | Use Tenant A token against Tenant B host | 403 tenant-host mismatch | Tenant isolation |
| AUTH-006 | P1 | All | Expire access token and refresh once | Single refresh; retried request succeeds once | Auth |
| AUTH-007 | P1 | All | Refresh token reuse / revoked refresh token | Reject; revoke family/session according to policy | Auth |
| AUTH-008 | P1 | All | Complete MFA enrollment, challenge, backup-code use and replay | One-time challenge and backup code; replay rejected | MFA |
| AUTH-009 | P1 | All | Switch workspace where user belongs to two tenants | Correct tenant-specific role/permission context | Tenant |
| AUTH-010 | P1 | All | Disable user while logged in elsewhere | Active session access revoked within stated SLA | Auth |
| AUTH-011 | P1 | All | Change role while browser tab remains open | Old permissions are invalidated; stale UI cannot call protected APIs | RBAC |
| AUTH-012 | P1 | All | Login with suspended / expired tenant | Blocked state; no business data API access | Subscription |

## B. Super Admin lifecycle

| ID | Priority | Persona | Preconditions / Action | Expected result | Area |
|---|---|---|---|---|---|
| SA-001 | P0 | Super Admin | Login to /super | Platform console only; no accidental tenant context | Super |
| SA-002 | P0 | Tenant Admin | Directly call /api/super/tenants | 403 | Super RBAC |
| SA-003 | P0 | Employee | Directly call Super Admin APIs | 401/403; no data | Super RBAC |
| SA-004 | P1 | Super Admin | Create tenant with unique slug and owner | Tenant + subscription + owner association transactionally consistent | Tenant lifecycle |
| SA-005 | P1 | Super Admin | Create duplicate slug/domain | Safe validation conflict; no duplicate provisioning | Tenant lifecycle |
| SA-006 | P1 | Super Admin | Assign plan/add-on, renew, suspend, reactivate | Entitlements and audit state consistent | Billing |
| SA-007 | P1 | Super Admin | Start impersonation of Tenant A | Explicit banner, target tenant binding, least privilege and audit event | Impersonation |
| SA-008 | P0 | Super Admin | Attempt cross-tenant access while impersonating A using B host | Denied; no context switching | Impersonation |
| SA-009 | P1 | Super Admin | Leave impersonation | Original session restored; tenant session removed | Impersonation |
| SA-010 | P1 | Super Admin | Force-disable purchased add-on then inherit | Purchase metadata retained; access revoked/restored per policy | Entitlement |
| SA-011 | P1 | Super Admin | Edit plan with existing subscribers | Effective date / proration semantics are explicit; existing data retained | Billing |
| SA-012 | P1 | Super Admin | Audit log read and mutation | Actor, tenant, before/after, timestamp and correlation ID retained | Audit |
| SA-013 | P1 | Super Admin | Backup snapshot and test restore in isolated DB | Integrity verified; restore does not overwrite live QA dataset | Backup |

## C. Tenant / workspace lifecycle

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| TEN-001 | P0 | Tenant Admin | Direct /tenant route with employee token | Blocked on server and client | Portal RBAC |
| TEN-002 | P1 | Tenant Admin | Complete onboarding setup | Organization, branch, department, designation and policy setup coherent | Onboarding |
| TEN-003 | P1 | Tenant Admin | Invite user to tenant | Invite bound to correct tenant and expiry | User lifecycle |
| TEN-004 | P1 | Tenant Admin | Assign role and module permissions | Only selected permissions become effective | RBAC |
| TEN-005 | P0 | Tenant Admin | Assign Super Admin/platform role to self | Anti-escalation rejects | RBAC |
| TEN-006 | P1 | Tenant Admin | Add user-level DENY to role-granted permission | DENY takes precedence across UI/API/mobile | RBAC |
| TEN-007 | P1 | Tenant Admin | Remove role while session is active | Old permissions invalidated | RBAC |
| TEN-008 | P1 | Tenant Admin | Disable module/add-on; direct URL + API call | Both denied; unrelated modules remain operational | Entitlement |
| TEN-009 | P1 | Tenant Admin | Exceed seat quota during employee import | Atomic rejection/partial policy as documented; no orphan users | Quota |
| TEN-010 | P1 | Tenant Admin | Change tenant timezone/currency/locale | UI, date boundaries and reports follow tenant configuration | Settings |
| TEN-011 | P1 | Tenant Admin | Suspend workspace | Business APIs blocked except documented billing/support routes | Subscription |
| TEN-012 | P1 | Tenant Admin | Export tenant data | Export includes only tenant's approved data; logged | Privacy |

## D. Employee lifecycle

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| EMP-001 | P1 | HR | Create employee without login | Employee record and employee code are created; no unwanted user account | Employee |
| EMP-002 | P1 | HR | Create employee with login provisioning | User + profile + employee link created atomically | Identity |
| EMP-003 | P1 | HR | Duplicate email / employee code | Validation conflict; no duplicate partial record | Employee |
| EMP-004 | P1 | HR | Change department / branch / designation | Effective assignment history retained | Lifecycle |
| EMP-005 | P1 | HR | Change manager | Reporting hierarchy validated; cycles rejected | Hierarchy |
| EMP-006 | P1 | HR | Promote employee | Effective-dated role/designation/salary workflow and audit | Lifecycle |
| EMP-007 | P1 | HR | Transfer branch or department | New manager scope and policies effective from transfer date | Lifecycle |
| EMP-008 | P1 | HR | Update statutory PII | Permission and masking rules applied; audit event recorded | PII |
| EMP-009 | P0 | Employee | Read another employee by ID | 403/404; no PII leakage | IDOR |
| EMP-010 | P1 | HR | Reset employee 2FA | Only authorized tenant HR/admin; session invalidation and audit | Account admin |
| EMP-011 | P1 | HR | Set/reset employee password | Strong password policy, session revocation, notification policy | Account admin |
| EMP-012 | P1 | HR | Bulk import with mixed valid/invalid rows | Clear row-level feedback; no orphan departments/users | Import |
| EMP-013 | P1 | HR | Terminate employee | Future access/roles/assets/approvals handled by controlled workflow | Offboarding |
| EMP-014 | P1 | HR | Reactivate terminated employee | Capacity and policy checks; historical data retained | Lifecycle |

## E. HR and manager workflows

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| HR-001 | P1 | HR Admin | Open HR dashboard | Tenant-scoped, real API-backed KPIs | Dashboard |
| HR-002 | P1 | HR Manager | Open organization directory | Only permitted departments/branches/fields | Scope |
| HR-003 | P1 | Department Manager | Open team dashboard | Direct/indirect reports per configured scope only | Scope |
| HR-004 | P1 | HR | Publish policy and acknowledgement task | Employee acknowledgement tracked and auditable | Policy |
| HR-005 | P1 | HR | Assign onboarding tasks | Correct owner/deadline/dependency; overdue escalation | Onboarding |
| HR-006 | P1 | HR | Document verification approve/reject | Only authorized verifier; reason and status history | Documents |
| HR-007 | P1 | HR | Recruitment candidate → offer → preboarding → employee | No duplicate identity; source candidate linkage preserved | Recruitment |
| HR-008 | P1 | HR | Performance goal → check-in → appraisal → calibration | State transitions and reviewer authority respected | Performance |
| HR-009 | P1 | HR | Exit request and clearance | Notice, handover, assets, dues, settlement and access revocation coordinated | Offboarding |
| HR-010 | P1 | Manager | Approve team requests | Only delegated/direct reports, including temporary delegate policy | Approvals |

## F. Attendance and leave lifecycle

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| ATT-001 | P1 | Employee | Check-in twice with same idempotency key | One punch/one attendance event | Attendance |
| ATT-002 | P1 | Employee | Check-in with GPS/location denied | Clear degraded UX; policy decides whether punch is allowed | Mobile |
| ATT-003 | P1 | Employee | Offline punch then reconnect and replay batch | Idempotent; no duplicate punches; valid tenant binding | Mobile |
| ATT-004 | P1 | HR | Shift roster reconciliation | Correct shift, grace, overtime and missing-punch state | Attendance |
| ATT-005 | P1 | Employee | Submit regularization | Pending request only; no immediate master attendance edit | Attendance |
| ATT-006 | P0 | Employee | Attempt regularize another employee ID | Denied; no attendance change | IDOR |
| ATT-007 | P1 | HR | Approve/reject regularization | State and attendance ledger atomically updated; actor/reason stored | Attendance |
| ATT-008 | P1 | HR | Lock attendance month | Subsequent edits fail with period-locked state | Period close |
| LEAVE-001 | P1 | Employee | Submit leave | Balance/notice/overlap/policy validations | Leave |
| LEAVE-002 | P1 | Employee | Apply overlapping/negative/invalid-date leave | Rejected with actionable validation | Leave |
| LEAVE-003 | P1 | Manager | Approve direct-report leave | Authorized workflow, balance reservation/consumption exactly once | Leave |
| LEAVE-004 | P0 | Employee | Approve leave by changing request ID | 403; no balance or status change | IDOR |
| LEAVE-005 | P1 | HR | Delegate approver during absence | Delegation valid only during date window and audited | Leave |
| LEAVE-006 | P1 | Employee | Cancel pending and approved leave | Policy-compliant reverse ledger and attendance/payroll correction | Leave |
| LEAVE-007 | P1 | HR | Adjust leave balance | Ledger entry with reason/actor; no direct silent balance overwrite | Leave |
| LEAVE-008 | P1 | HR | Accrual and carry-forward | Correct yearly boundaries, expiry and concurrency | Leave |
| LEAVE-009 | P1 | Payroll | Calculate LOP from approved attendance/leave | No double deductions; reproducible period snapshot | Payroll integration |

## G. Payroll, tax, statutory and payments

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| PAY-001 | P0 | Employee | GET tenant payroll employee list | Denied; only self-service resources accessible | PII |
| PAY-002 | P0 | Employee | Read another employee's payslip/Form 16/tax declaration | 403/404 | IDOR |
| PAY-003 | P0 | Custom role | Read payroll endpoint without payroll permission | Denied regardless of absence of literal employee role | RBAC |
| PAY-004 | P0 | Employee | POST salary assignment with arbitrary employeeId | 403; no mutation | IDOR |
| PAY-005 | P0 | Employee | Verify tax proof / change declaration status | 403 | RBAC |
| PAY-006 | P0 | HR/Payroll Officer | Assign salary structure to foreign-tenant employee | 404/403; no cross-tenant update | Tenant |
| PAY-007 | P1 | HR | Add effective-dated salary revision | Previous assignment preserved; no overlap; audit | Salary |
| PAY-008 | P1 | Payroll Officer | Calculate monthly payroll | Deterministic calculation against frozen inputs | Payroll |
| PAY-009 | P1 | Payroll Officer | Calculate twice using same idempotency key | No duplicate payroll run/payslips | Idempotency |
| PAY-010 | P1 | Payroll Officer | Validation with missing attendance/bank/structure | Blockers and warnings separated; no finalization | Validation |
| PAY-011 | P1 | Maker | Submit payroll for review | Snapshot locked for checker review | Maker-checker |
| PAY-012 | P0 | Same maker | Attempt self-approval when policy requires separation | Denied | SoD |
| PAY-013 | P1 | Checker | Approve payroll | Authorized transition only; exceptions recorded | Approval |
| PAY-014 | P1 | Payroll Officer | Finalize payroll | Immutable run/payslip snapshots | Immutability |
| PAY-015 | P0 | Employee | Trigger tenant bank disbursement endpoint | 403 | RBAC |
| PAY-016 | P0 | Payroll Officer | Dispatch bank batch without checker approval | Denied | Disbursement |
| PAY-017 | P0 | Provider simulator | Simulate timeout / rejected payout | Run is not marked paid; retry is idempotent | Payment |
| PAY-018 | P1 | Finance | Provider confirms partial settlement | Partial status and reconciliation supported | Payment |
| PAY-019 | P1 | Finance | Reverse/refund failed payroll transfer | Reversal linked to original transaction; audit retained | Payment |
| PAY-020 | P1 | Employee | Submit tax declaration and proof | Own record only; secure private document reference | Tax |
| PAY-021 | P1 | HR | Verify tax proof and approve amount | Authorized, amount bounded, proof status and declaration aggregate atomic | Tax |
| PAY-022 | P1 | Payroll | Generate Form 16 for financial year | Correct employee, financial year, assessment year and statutory manifest | Tax |
| PAY-023 | P1 | Payroll | Close statutory return period | Reconciled data, versioned rules, locked filing snapshot | Compliance |
| PAY-024 | P1 | Payroll | Re-open locked payroll period | Explicit permission, reason, approval and immutable correction trail | Period close |

## H. Shared application flows: Chat, Todo, Mail, Calendar, Gantt

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| CHAT-001 | P1 | HR + Employee A | Send message, refresh, open on both clients | Persisted message; correct unread/read state | Chat |
| CHAT-002 | P0 | Employee B | Attempt open conversation not a participant | 403/404; no message/attachment metadata | Chat IDOR |
| CHAT-003 | P0 | Employee | Download attachment by guessed media ID | Denied unless conversation participant and tenant matches | Chat IDOR |
| CHAT-004 | P1 | Group Admin | Add/remove member and transfer ownership | Role/state transitions and tenant membership enforced | Chat groups |
| CHAT-005 | P1 | User | Block/report user | Report visibility limited to authorized moderation | Safety |
| CHAT-006 | P1 | Caller | Join/leave/end call and signal | Only participants; meeting lifecycle correct | Calling |
| TODO-001 | P1 | HR | Create and assign task | Assignment only to active same-tenant identities | Todo |
| TODO-002 | P1 | Employee | Update own assigned task | Permitted fields only; activity trail retained | Todo |
| TODO-003 | P0 | Employee | Edit/delete task not assigned/owned | Denied | Todo IDOR |
| TODO-004 | P1 | HR | Add checklist/comment/share | Access follows task visibility/role policy | Todo |
| TODO-005 | P1 | Employee | Complete checklist after task closed | Policy-consistent state; no hidden reopen | Todo |
| GANTT-001 | P1 | HR + Employee | Create task dates; compare HR and employee Gantt | Same canonical task state; no hardcoded/mock data | Gantt |
| GANTT-002 | P1 | Manager | Move task date/dependency | Dependency, date and assignment validation | Gantt |
| MAIL-001 | P1 | User | Connect/configure mailbox and send test | OAuth/token state secure; tenant isolation | Mail |
| MAIL-002 | P0 | Employee | Send via SMTP endpoint without mail permission | Denied/rate-limited | Email |
| MAIL-003 | P1 | User | Send to invalid, excessive or untrusted recipient list | Validate, limit, audit; prevent abuse | Email |
| MAIL-004 | P1 | User | Send HTML with script/event-handler payload | Sanitized/escaped; no stored/reflected XSS | Email |
| CAL-001 | P1 | User | Create event and invite attendee | Tenant and invitee policy validated | Calendar |
| CAL-002 | P0 | Non-participant | Read private event by ID | Denied | Calendar IDOR |
| CAL-003 | P1 | User | Update recurrence, cancel, RSVP and share | Recurrence exceptions and notification state consistent | Calendar |
| CAL-004 | P1 | Public user | Public booking/cancel with invalid or replayed token | Rate-limited, token-bound, no PII leakage | Public booking |
| CAL-005 | P1 | Admin | Provision meeting room / process reminders | Privileged operations protected from ordinary users | Calendar |

## I. Projects, CRM, Finance, Inventory and other business modules

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| PROJ-001 | P1 | Project Admin | Create project and assign members | Only entitled tenant users; owner/audit recorded | Projects |
| PROJ-002 | P0 | Non-member | Read project/task/file by ID | Denied unless shared scope exists | Projects IDOR |
| PROJ-003 | P1 | Member | Create/update task, sprint, milestone | Project membership and action permission enforced | Projects |
| PROJ-004 | P1 | Project Admin | Gantt dependency/cycle and date validation | No invalid dependency graph or impossible dates | Projects |
| PROJ-005 | P1 | Project Admin | Upload/download file | Tenant/project scope, content scanning and signed URL | Files |
| CRM-001 | P1 | Sales | Lead create → qualify → convert | One conversion; source provenance preserved | CRM |
| CRM-002 | P1 | Sales | Deal stage, proposal send/accept/reject/convert | Valid state machine; audit and idempotency | CRM |
| CRM-003 | P0 | Non-owner | Read another assigned lead/deal | Assignment/team scope enforced | CRM IDOR |
| CRM-004 | P1 | Public recipient | Respond to proposal token | Token expiry/replay and allowed state transitions enforced | Public CRM |
| FIN-001 | P1 | Finance | Invoice → payment → receipt → ledger | Balanced, idempotent, reconciled postings | Finance |
| FIN-002 | P0 | Employee | Access finance APIs without role/permission | Denied | Finance RBAC |
| INV-001 | P1 | Inventory | Receive/transfer/adjust stock | Atomic movement ledger and non-negative/allowed stock policy | Inventory |
| INV-002 | P1 | Inventory Admin | Repeat stock-transfer request | Idempotency prevents duplicate movement | Inventory |
| INT-001 | P1 | Tenant Admin | Configure external integration | Secrets vault-encrypted, least-scope OAuth and masked output | Integrations |
| INT-002 | P1 | Webhook | Replay unsigned/invalid webhook | Rejected; valid event idempotent | Webhooks |
| RPT-001 | P1 | All roles | Export report | Same row/field scope as source screens | Reports |
| RPT-002 | P1 | Tenant Admin | Export tenant data | No cross-tenant rows or secrets | Privacy |

## J. Mobile app and cross-platform parity

| ID | Priority | Persona | Action | Expected result | Area |
|---|---|---|---|---|---|
| MOB-001 | P0 | All | Force common bootstrap failure with /me success only | Protected app remains blocked if tenant/RBAC manifest absent | Bootstrap |
| MOB-002 | P1 | All | Refresh token after 401 with concurrent API requests | Single-flight refresh; no duplicate session mutation | Auth |
| MOB-003 | P1 | Employee | Offline punch replay | Same idempotency and validation as online flow | Attendance |
| MOB-004 | P1 | Employee | Open notification after logout | Redirect to sign-in; no protected payload leak | Deep link |
| MOB-005 | P1 | Employee | Permission revoked while app remains foreground | Protected action blocked after policy refresh | RBAC |
| MOB-006 | P1 | Employee | Deny camera/location/file permission | Recovery UX; no crash or false success | Native |
| MOB-007 | P1 | All | App version below minimum | Server-authoritative forced upgrade | Version |
| MOB-008 | P1 | All | Tenant subscription expires during active app | Protected modules immediately blocked | Subscription |
| MOB-009 | P1 | Employee | Preview/download chat/document files | Correct private URI and native viewer | Files |
| MOB-010 | P1 | Employee | Biometric disabled/unavailable | Passkey/credential policy fallback; no auth bypass | Device security |
| MOB-011 | P1 | All | Change role/tenant on web then open mobile | Fresh server-authoritative identity/permission state | Cross-platform |
| MOB-012 | P1 | QA | Compare key HR, leave, payroll, tasks and chat flows web/mobile | Same business rules and status transitions | Parity |

## K. Performance, resilience, accessibility and usability

| ID | Priority | Test | Expected result |
|---|---|---|---|
| PERF-001 | P1 | 1k/10k employee directory query | p95 target agreed; stable pagination; no unbounded scans |
| PERF-002 | P1 | Payroll calculate for representative tenant size | Bounded memory/latency; deterministic totals; no N+1 explosion |
| PERF-003 | P1 | Chat 50 concurrent tenant users | No cross-tenant event fanout; stable latency and reconnect |
| PERF-004 | P1 | Calendar and Gantt with 5k tasks/events | Server pagination/windowing; stable interaction |
| PERF-005 | P1 | API rate limits on auth/email/export/search | Policy-based 429; Retry-After; no noisy-neighbour tenant impact |
| RES-001 | P1 | DB timeout during multi-model mutation | Transaction rollback or outbox recovery; no partial state |
| RES-002 | P1 | Notification/email provider outage | Outbox retry and dead-letter visibility |
| RES-003 | P1 | WebSocket disconnect/reconnect | No duplicate message or stale presence |
| A11Y-001 | P2 | Keyboard-only critical workflows | Logical focus order and visible focus |
| A11Y-002 | P2 | Screen reader login, form, table, dialog | Labels, roles, error announcement |
| A11Y-003 | P2 | Color contrast and reduced motion | WCAG target satisfied |
| UX-001 | P1 | Empty/loading/error/success states | No blank or false-success states |
| UX-002 | P1 | Refresh/deep link to create/edit/detail routes | Stable route and breadcrumb context |
| UX-003 | P1 | All tables | Search/filter/sort/pagination consistent and server-side for large sets |

## L. Existing test source map (tests are defined, not certified as passed)

| Suite | Source | Evidence class |
|---|---|---|
| Critical multi-role workflows | `tests/e2e/masterhrms-critical-workflows.spec.ts` | Playwright spec; credential-gated skips |
| Enterprise navigation/RBAC/add-ons | `tests/e2e/enterprise-nav-rbac-addons.spec.ts` | Playwright spec; needs live QA |
| Payroll UI suite | `tests/e2e/paydesk-complete-payroll-suite.spec.ts` | Some mock JWT / UI-focused coverage |
| Project UI suite | `tests/e2e/project-flow-complete-suite.spec.ts` | Some mock JWT / UI-focused coverage |
| HR RBAC | `server/src/tests/hr-rbac.test.ts` | Unit middleware tests |
| Negative security/queue | `server/src/tests/negative-security-and-queue.test.ts` | Unit security tests |
| Mobile superapp | `server/src/services/__tests__/mobile-superapp.test.ts` | Service + mocked HTTP integration tests |
| Mobile phase 24 | `server/src/tests/phase24-mobile-e2e-certification.test.ts` | Static/mocked cross-file checks and middleware tests |
| Security foundation | `server/src/services/security/__tests__/security-foundation.test.ts` | SSRF, vault, HMAC, HTML sanitizer unit tests |
| Backup/restore security | `server/src/modules/backup-restore/__tests__/backup-restore-security.test.ts` | Service/router mocked security tests |
| Attendance punctuality | `server/src/tests/attendance-punctuality.test.ts` | Pure service tests |
| Add-on/RBAC | `server/src/tests/addon-master-control-and-rbac.test.ts` | Resolver/middleware tests |
| Projects RBAC | `server/src/tests/projects-addon-rbac.test.ts` | Permission catalogue/unit tests |

## M. Execution record template

For each test attach:
- Test ID and build commit SHA.
- Environment identifier (QA only; never credentials).
- Persona and tenant fixture IDs (synthetic).
- Start/end time and tester/CI run URL.
- Actual status code and redacted response body.
- Screenshot, Playwright trace, browser console and network log references.
- Relevant DB before/after evidence or audit event ID.
- Result: PASS / FAIL / BLOCKED / NOT-RUN.
- Defect ID and retest result.
