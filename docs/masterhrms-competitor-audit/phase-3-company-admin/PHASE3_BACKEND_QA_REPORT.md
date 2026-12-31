# PHASE 3 — BACKEND & API QA REPORT

**Date:** 31 December 2026  
**Scope:** Company Admin Portal Backend APIs (`CA-01`–`CA-21` + shared `CA-22` backend contracts) across `server/src/`  
**Database Safety:** **0** Prisma schema edits, **0** migrations/SQL, **0** `.env` edits, **0** production DB writes.

---

## 1. Backend Verification Scorecard

| Verification Check | Command | Empirical Result |
|---|---|---|
| **Server TypeScript Compile** | `Push-Location server; npx tsc --noEmit` | **PASS (`0` errors, exit `0`)** |
| **Phase 3 Cluster A (`CA-01`–`CA-04`, `workspace.routes.ts`)** | `npx vitest run src/tests/phase3-ca01-ca04-tenant-governance.test.ts` | **`19 / 19` PASS** |
| **Phase 3 Cluster B (`CA-05`–`CA-07`, `cms.routes.ts`)** | `npx vitest run src/tests/phase3-ca05-ca07-billing-settings-comms.test.ts` | **`17 / 17` PASS** |
| **Phase 3 Cluster C (`CA-08`–`CA-12`, `platform-foundation.routes.ts`)** | `npx vitest run src/tests/phase3-ca08-ca12-ops-integrations-workflows.test.ts` | **`21 / 21` PASS** |
| **Phase 3 Cluster D (`CA-13`–`CA-21`, `paydesk-payroll.routes.ts`)** | `npx vitest run src/tests/phase3-ca13-ca21-hrms-analytics.test.ts` | **`27 / 27` PASS** |
| **Total New Phase 3 Server Tests** | `4` new test files | **`84 / 84` PASS (`100%`)** |
| **Full Server Vitest Regression** | `Push-Location server; npx vitest run --testTimeout=30000` | **`125 / 140` files (`998 / 1,020` tests)** vs Phase 2 baseline `118 / 136` (`891 / 911`) — **`3` fewer failing files, `0` new file regressions** |

---

## 2. Backend API Hardening & Business-Logic Coverage (`85` Server Files Hardened)

- **Tenant Governance (`CA-01`–`CA-04`):**
  - Unified `company_admin` / `administrator` / `owner` across `hr-rbac.middleware.ts`, `domain-rbac.middleware.ts`, `company-profile.routes.ts`, and `workspace.routes.ts`; enforced explicit `deniedPermissions` precedence across all domain & admin guards.
  - Hardened `dashboard.routes.ts` (`tenant.dashboard.view`, real storage aggregates, HTTP 500 on DB outage) and `hr-dashboard.routes.ts` (full unsliced `leaveSummary.pendingCount`, explicit leave approval RBAC).
  - Hardened `tenant-onboarding.routes.ts` (stopped unauthenticated `setupToken` re-issuance after `ACTIVATED`, admin guard on `PUT /tour`, `resolveTenantContext`, strict 15-char GSTIN regex, `incorporationDate`/`financialYearStartMonth` in `GET /state`, audit logs) and `workspace-bootstrap.routes.ts` (`resolveTenantContext`).
  - Hardened `workspace.routes.ts`: `newPassword ?? password` defensive reset compatibility, `TARGET_USER_DISABLED` block on `login-as`, disabled status persistence on `POST /users`, reserved-role block + `permissionVersion` bump + audit on `PUT /users/:id`, `LAST_WORKSPACE_ADMIN` anti-lockout + orphan cleanup on `DELETE /users/:id`, transactional + `*`/`super.*`-blocked `PUT /roles/:id` and `POST /roles/:id/duplicate`, AES-256-GCM encryption + masking of all 8 third-party/SMTP integration credential sections, SMTP `SsrfGuardService`, `no-store` export headers, magic-byte/SVG brand upload validation, and strict `tenantId`-scoped `GET /login-history`.
- **Billing, Settings, Domains, SAML & Comms (`CA-05`–`CA-07`):**
  - `addons.routes.ts` & `billing.routes.ts`: closed all 4 add-on payment/trial bypasses (exact slug match on `/subscribe` & `/install`, `gatewayOrderId` + `planId` match on `/verify-payment`, 404 unknown slug, single-use `/trial`), wired live Razorpay `/v1/orders` with fail-closed `503` when unconfigured in prod, fixed annual UTR `priceAnnual` verification, blocked `javascript:`/`data:` `receiptUrl`, switched to `TenantSequenceService`, mounted `resolveTenantContext`, added `invalidateAuthCache` & audit logs.
  - `settings.routes.ts`, `invoices.routes.ts`, `workspace-routing.routes.ts`, `hrm-extensions.routes.ts`, `saml-sso.routes.ts`, `tenant-domain.routes.ts`: S3 endpoint SSRF guard, sensitive settings read/write lockdown, removed `roles.length === 0` bypass on invoice templates, Workspace-Admin-only rename & firewall IP bans with `SELF_LOCKOUT_PREVENTED` (`0.0.0.0/0` + caller IP), eliminated SAML cert oracle & `Host` header reflection, rejected-domain state fix + audit.
  - `cms.routes.ts`, `platform-settings-sanitizer.ts`, `hr-mail-templates.routes.ts`, `sms-gateway.{routes,service}.ts`, `alerts.routes.ts`, `alert-notification.service.ts`: blocked non-admin reads of WhatsApp/AI `CmsPage` slugs & redacted all AI/WhatsApp/bot secrets, SMTP SSRF on test emails, omnichannel inbox RBAC + non-spoofable caller identity + DLT field persistence (`templateId`, `route`, `dltEntityId`), encrypted persistent alert configs.
- **Integrations, Audit, Support, Workflows & Collaboration (`CA-08`–`CA-12`):**
  - Fixed live `TENANT_CONTEXT_REQUIRED` crashes in `webdav.routes.ts` & `tenant-productivity-oauth.routes.ts`; hardened `biometric.routes.ts` (SSRF guard, ADMS auth/IP check, read/write RBAC split, `apiKey` masking, audit); fixed `integration.routes.ts` pre-auth webhook routing + unmasked secret `rawBody` HMAC; enforced `allowApiKeys` guardrail + `resolveTenantContext` on `public-api`; removed fake stub files in `external-connectors.service.ts`.
  - Locked down `GET /shared/audit-trail`, aligned `comment || comments || remarks` on shared approvals, validated `activity-logs` date ranges, removed hardcoded fake `"Acme Enterprises Ltd"` statutory defaults in `compliance.routes.ts`.
  - Added RBAC + audit to `knowledge-base.routes.ts`, ticket meeting ownership in `helpdesk.routes.ts` (+ mock-safe `groupBy`/`count` SLA stats), `resolveTenantContext` + URL scheme validation on `platform-support.routes.ts`.
  - Locked down `custom-fields.routes.ts` (RBAC + tenant `customFieldId` check + ownership), fixed `forms.routes.ts` (`answers ?? responses`, caller binding, XSS sanitization, real SHA-256 verification), removed blanket `allowReads: true` leaks on `esignature.routes.ts`, `forms.routes.ts`, and `workflows.routes.ts`.
  - Hardened `files.routes.ts` (path-root containment + `nosniff` + CSP `sandbox` + active-markup `attachment` + admin stats guard), `internal-reminders`, `todos.routes.ts` categories, `notice-board.service.ts` contract, `announcements.routes.ts` draft scoping, and `chat-extensions.routes.ts` starred-message thread re-authorization.
- **Core HRMS, Payroll, Expenses, Recruitment, LMS, OKR, Assets, Documents & Analytics (`CA-13`–`CA-21`):**
  - Hardened `awards.routes.ts` & `certificate-studio.routes.ts` (write RBAC + `preview-pdf` guard + `DELETE /templates/:id`), `organization.routes.ts` (manager-change privacy), `hr-org-entities.routes.ts` (`lwfRegistrationNo` + tenant FK validation), `master-data.blueprint.ts` (`where.AND` + safe `sortBy`).
  - Hardened `offboarding.routes.ts` (dual asset-table check + `revokeAllSessions`/`invalidateAuthCache`), `employee.service.ts` (strong password + session revocation + self current-password check), `probation.service.ts`, `hr-employees.routes.ts`, `hr-profile-changes.routes.ts`, `employees.routes.ts` (bounded query).
  - Hardened `hr-attendance.routes.ts` (manager direct-report scoping + tenant check + removed shadowed shift routes), `attendance.routes.ts` (month-lock enforcement on `/reconcile`), `leave.routes.ts` (`managerId` hierarchy + bounded query).
  - Closed unmasked Employee PII dumps (`salary`/`pan`/`aadhaar`/`bankAccount`/`bankIfsc`) & IDORs in `expenses.routes.ts`, `recruitment.routes.ts`, `hr-recruitment.routes.ts`, `training.routes.ts`, `lms.routes.ts`, `hr-training.routes.ts`, `okr.routes.ts`, `assets.routes.ts`, `hr-assets.routes.ts`, and `documents.routes.ts`.
  - Unified Payroll RBAC across `hr-payroll.routes.ts`, `payroll-phase3.routes.ts`, `payroll-cycles.routes.ts`, `statutory-returns.routes.ts`, `payroll.routes.ts`, and `paydesk-payroll.routes.ts`; restricted `PUT /guardrails` security flags to Workspace Admin/Owner with validation & audit; added CA-22 query-param parity (`payrollRunId||runId`, `inputType||type`, `financialYear||fy`, `year||months`).
  - Locked down `ai-business-advisor.routes.ts` & `ai.routes.ts` (masked-key preservation, admin gateway/templates, self/admin history, live Prisma hiring forecast), `smart-dashboard.service.ts` (exact permission matcher, overview 403 gate), and `smart-reports.routes.ts` (entitlement checks on all 8 endpoints, pure-HRMS catalogue support, removed `store_manager` payroll-sheet leak).

---

## 3. Regressions Caught & Remediated During Full Server Regression

Running the full `140`-file regression suite caught `6` compatibility regressions against pre-existing suites, ALL `6` of which were cleanly resolved and re-verified without weakening any security control:
1. `helpdesk.routes.ts`: added `typeof groupBy === "function"` guard with `findMany` fallback for partial mock in `phase1-hr-talent-exit.test.ts` → **PASS**.
2. `tenant-domain.routes.ts`: narrowed delegated permission from `["tenant.settings.manage", "settings.manage"]` to `["tenant.settings.manage"]` so `hr_admin` in `phase1-tenant-admin.test.ts` stays strictly blocked (403) → **PASS**.
3. `statutory-returns.routes.ts`: preserved strict `core-hr-payroll-statutory.test.ts` denial for bare `payroll_admin` without explicit statutory permission while allowing Company Admin/Owner/HR/Finance Admin & explicit `hrm.payroll.manage` → **PASS**.
4. `hrm-extensions.routes.ts`: retained inline `requireRole("super_admin", "tenant_admin", "admin", "workspace_admin", "company_admin", "owner")` alongside `requireFirewallWorkspaceAdmin` to preserve `phase2-sa06-rbac-compliance.test.ts` → **PASS**.
5. `offboarding.routes.ts`: executed `await prisma.assetAssignment.count({` sequentially before `prisma.asset.count({` to preserve `wave1-batch-a.test.ts` (`FIX-015`) while checking both tables → **PASS**.
6. `CMS/src/app/(workspace)/activity-logs/page.tsx`: preserved `(selectedLogForDetails as any).metadata` / `.metadataJson` alongside new `beforeJson`/`afterJson` views for `wave3-batch-a.test.ts` → **PASS**.
