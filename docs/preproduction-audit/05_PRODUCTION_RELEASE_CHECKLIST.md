# MasterHRMS — Production Release Readiness Checklist

**Baseline:** 2026-12-15  
**Release decision:** HOLD until mandatory P0 gates are evidenced.  
**Scope:** CMS web, Express API, PostgreSQL/Prisma, mobile app, background jobs and integrations.

Use this checklist for a specific release candidate SHA. A checked item must have a linked piece of evidence. “Code exists” is not evidence of successful operation.

## 1. Release identity and ownership

- [ ] Release candidate commit SHA recorded.
- [ ] Release branch and target environment recorded.
- [ ] Build artefacts, mobile package version and schema migration version recorded.
- [ ] Release owner, QA owner, security owner and rollback owner assigned.
- [ ] Change list, PRs, known defects and risk acceptance approved.
- [ ] Production deployment window and stakeholder communication approved.
- [ ] No unreviewed application source changes after certification.

## 2. Source, build and CI

- [ ] Root lint passes.
- [ ] CMS typecheck and production build pass.
- [ ] Server typecheck and production build pass.
- [ ] Mobile typecheck and platform builds pass.
- [ ] Prisma client generated from the release schema.
- [ ] Schema encoding validation passes.
- [ ] Migration drift check passes against a production-like copy.
- [ ] No pending destructive migration without an approved data plan.
- [ ] Route integrity validation passes or all exceptions are approved.
- [ ] Test suite is executed; skipped tests are listed and justified.
- [ ] Playwright authenticated QA suites run with seeded test identities.
- [ ] No critical/high test failure remains open.
- [ ] No secrets committed; secret scanner and dependency/SBOM checks complete.
- [ ] CI is required on PR/merge and release branch; no “green by default” or skipped workflow.
- [ ] Build artefacts are reproducible and traceable to commit SHA.

## 3. Identity, authentication and session security

- [ ] Login, password reset, OTP, MFA setup/challenge/recovery tested.
- [ ] Session refresh, token rotation and logout revocation tested.
- [ ] Device-session revocation verified from another active device.
- [ ] Account lockout and rate limiting configured.
- [ ] Session cookie flags, CSRF policy and secure storage checked.
- [ ] Password hash parameters and migration policy reviewed.
- [ ] Super Admin impersonation audited, target-host bound and easy to exit.
- [ ] Stale session and role revocation behaviour measured against a documented SLA.
- [ ] Service-to-service and webhook credentials use dedicated identities/scopes.

## 4. Tenant isolation and RBAC

- [ ] Every API request resolves one authoritative tenant context.
- [ ] Host, JWT, cookie, header, route parameter and body tenant mismatch tests pass.
- [ ] Cross-tenant reads/writes tested for every high-risk resource.
- [ ] Permission catalogue is canonical and documented.
- [ ] Explicit DENY overrides role grants, defaults and frontend elevation.
- [ ] Custom roles and multiple-role users tested.
- [ ] Own/assigned/team/department/branch/tenant scopes enforced server-side.
- [ ] Role changes and overrides invalidate session/auth caches.
- [ ] Direct URL access and direct API access use consistent policy.
- [ ] Module/add-on entitlements enforced server-side, not only hidden in navigation.
- [ ] Background jobs, reports, notifications, exports and WebSocket channels preserve tenant context.
- [ ] Admin actions and impersonation have audit records.

## 5. Payroll and statutory controls — mandatory P0 gate

- [ ] Employee cannot read tenant-wide salary/PII, payslips, tax declarations or Form 16.
- [ ] Custom employee role cannot bypass self-only payroll policy.
- [ ] Manager access is limited to explicit team scope and approved fields.
- [ ] Salary assignment requires dedicated permission and tenant-bound employee/structure IDs.
- [ ] Salary revisions are transactional, effective-dated and historical.
- [ ] Payroll calculation uses a frozen input set and deterministic rule version.
- [ ] Attendance, leave, LOP, overtime and timesheet reconciliations pass.
- [ ] Pre-flight validation distinguishes blockers and warnings.
- [ ] Maker/checker separation of duties is enforced.
- [ ] Finalized payroll and payslip snapshots cannot be silently edited.
- [ ] Tax declaration submission is self-only unless a separate explicit administrative policy applies.
- [ ] Proof verification and declaration approval require permission and tenant ownership.
- [ ] Statutory rules are versioned, effective-dated and restricted to authorized roles.
- [ ] Form 16/other statutory output reconciles to final payroll snapshot.
- [ ] Bank file and payment instruction generation protect account data.
- [ ] Provider acknowledgement/settlement—not request dispatch—drives paid state.
- [ ] Idempotency, partial payout, failed payout, reversal and reconciliation tested.
- [ ] No real bank transfer in QA; provider sandbox only.

## 6. HR, employee lifecycle, attendance and leave

- [ ] Employee onboarding and user provisioning are atomic or recoverable.
- [ ] Duplicate email/code handling verified.
- [ ] Org hierarchy and manager cycle prevention verified.
- [ ] Transfer/promotion/salary change preserve effective-date history.
- [ ] Employee PII masking and field permissions verified for list and detail endpoints.
- [ ] Attendance punch is idempotent; offline replay does not duplicate.
- [ ] GPS/device policy and permission-denied behaviour defined.
- [ ] Regularization requests are pending until authorized approval.
- [ ] Leave overlap, notice, balance, half-day, holiday, carry-forward and reversal tested.
- [ ] Manager scope and delegated approver policy tested.
- [ ] Timesheet approve/reject and period lock tested.
- [ ] Payroll cutoff and locked-period correction/reopen policy tested.
- [ ] Termination/exit clears access and closes all required workflows.
- [ ] Data retention and legal hold policy applied to former employees.

## 7. Shared apps and business modules

- [ ] Chat conversation participants, group roles, attachments and call participants tested.
- [ ] Chat message delivery/read/retry and websocket reconnect tested.
- [ ] Todo owner/assignee/watcher authorization tested.
- [ ] Gantt dependencies and date calculations tested against canonical tasks.
- [ ] Mail account connection and outbound send permission tested.
- [ ] Email HTML/template sanitization and outbound limits verified.
- [ ] Calendar events, sharing, recurrence, booking tokens and ICS export scope tested.
- [ ] Projects membership, task/sprint/milestone/file authorization tested.
- [ ] CRM lead/deal/proposal ownership and public token lifetimes tested.
- [ ] Finance ledger posting, invoice and payment reconciliation tested.
- [ ] Inventory/Procurement movement idempotency and audit tested.
- [ ] AI/integration add-ons enforce entitlement, budget and secret boundaries.
- [ ] All direct routes have correct portal, permission, entitlement and navigation metadata.
- [ ] Empty, loading, error, retry and success states verified.

## 8. Mobile release

- [ ] Required bootstrap dependencies fail closed.
- [ ] Token and session stored only in secure storage on native platforms.
- [ ] Permission refresh after role change/revocation tested.
- [ ] Offline attendance queue, GPS validation and replay tested.
- [ ] App update and subscription-expiry gates tested.
- [ ] Push token registration, rotation and deletion tested.
- [ ] Notifications deep-link only after authentication and route authorization.
- [ ] File download, share and native viewer tested with private assets.
- [ ] Biometric/passkey states do not bypass server authentication.
- [ ] Android signing and iOS signing configured outside source.
- [ ] No production cleartext HTTP/private-LAN API override.
- [ ] Device compatibility, screen size, accessibility and reduced motion tested.
- [ ] Store listing/privacy declarations and permission disclosure reviewed.

## 9. API, file and integration security

- [ ] OWASP-aligned threat model and approved scoped DAST assessment completed.
- [ ] BOLA/BFLA/IDOR negative tests pass on synthetic data.
- [ ] Input validation, mass assignment and state-machine tampering tested.
- [ ] SSRF protection verified with controlled DNS/test sink.
- [ ] Upload size, type, malware scanning, private storage and path traversal protections verified.
- [ ] Signed URLs short-lived, scoped and non-replayable where policy requires.
- [ ] Webhook signature, timestamp tolerance, event replay and idempotency verified.
- [ ] OAuth scopes are least privilege and refresh token vault protected.
- [ ] API rate limits cover login, OTP, send, exports, search, upload and public booking.
- [ ] CORS allowlist and CSP match required app origins.
- [ ] Error output does not reveal secrets, PII, stack trace or SQL.
- [ ] Logging redacts credentials, tokens, OTP and statutory PII.

## 10. Database, backup and disaster recovery

- [ ] Production DB version, extensions, collation, timezone and connection limits confirmed.
- [ ] Migrations tested against production-like copy and backup.
- [ ] Index and query plan review complete for tenant filters and high-volume resources.
- [ ] Database credentials are least privilege and not shared with developer accounts.
- [ ] Database TLS and network restrictions enabled.
- [ ] Backup schedule, retention, encryption and offsite copy configured.
- [ ] Restore test completed into isolated environment.
- [ ] Recovery Point Objective (RPO) and Recovery Time Objective (RTO) agreed and tested.
- [ ] Tenant deletion/export/retention and point-in-time restore policy documented.
- [ ] Queue/outbox/failed job recovery tested.
- [ ] Data migrations include rollback/forward recovery and reconciliation queries.

## 11. Performance, availability and observability

- [ ] Load profile agreed for login, employee search, dashboard, chat, payroll, reports and mobile bootstrap.
- [ ] Baseline and peak load tests run only in approved QA/staging.
- [ ] p50/p95/p99 latency, error rate, throughput and resource limits recorded.
- [ ] No unbounded list/report endpoint; pagination enforced.
- [ ] N+1 queries and large JSON includes reviewed.
- [ ] Cache keys include tenant and permission version where necessary.
- [ ] Rate limiting and queue backpressure protect noisy-neighbour tenants.
- [ ] Structured logs include request/correlation ID, actor and tenant without secrets.
- [ ] Error monitoring and alerts tested.
- [ ] Alerts exist for DB saturation, API 5xx, queue lag, failed mail, payment mismatch and mobile bootstrap failures.
- [ ] On-call owner, runbooks and escalation path published.

## 12. Legal, privacy and operational

- [ ] Privacy policy, terms, DPA and subprocessors reviewed.
- [ ] Data residency and cross-border transfer requirements reviewed.
- [ ] Consent and notification preferences enforced.
- [ ] Employee/customer data access and export audited.
- [ ] Retention, deletion, legal hold and breach-response process documented.
- [ ] Security incident response contacts and notification timelines approved.
- [ ] Third-party integrations and SDKs inventoried.
- [ ] Customer support impersonation and support data access restricted/audited.
- [ ] Production admin accounts use MFA and least privilege.
- [ ] Access review completed for developers, vendors and CI.

## 13. Go / no-go criteria

### GO only if all are true
- [ ] No open P0 defects.
- [ ] No unresolved critical/high security issue without documented owner-approved risk acceptance.
- [ ] All P0 payroll/tenant/RBAC negative tests pass in QA.
- [ ] All critical lifecycle E2E cases pass with real seeded identities and backend.
- [ ] Migration, backup and restore evidence is attached.
- [ ] Monitoring, alerting, on-call and rollback are ready.
- [ ] Security assessment scope and retest evidence are recorded.
- [ ] Product owner, engineering owner and security owner sign off.

### Automatic NO-GO triggers
- Any cross-tenant data read/write.
- Employee can read another employee's salary/payslip/PII.
- Unauthorized user can assign salary, verify tax proof, approve payroll or initiate payout.
- Payroll is marked paid without provider settlement evidence.
- Tenant Admin/HR/Employee can access Super Admin API.
- Stale/revoked permission continues to authorize sensitive API requests.
- Backup restore or migration risks unrecoverable data loss.
- Critical runtime outage, unbounded data export or secret leakage.

## 14. Sign-off record

| Role | Name | Decision | Date | Evidence / ticket |
|---|---|---|---|---|
| Product Owner | | Pending | | |
| Engineering Lead | | Pending | | |
| QA Lead | | Pending | | |
| Security Reviewer | | Pending | | |
| Operations / DevOps | | Pending | | |
| Payroll / HR Business Owner | | Pending | | |

**Release candidate SHA:**  
**QA environment:**  
**Test execution report URL:**  
**Security assessment report URL:**  
**Rollback plan URL:**  
