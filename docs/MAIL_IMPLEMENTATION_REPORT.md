# MASTERHRMS — Hybrid Mail Implementation Report

**Date:** 2026-12-17
**Branch:** `main` (local working tree; **no commits, pushes, deployments, production data changes, environment changes, or schema migrations were performed**)

## 1. New files

| File | Purpose |
|---|---|
| `server/src/services/email/mail-hybrid.types.ts` | Shared types, errors, validators, sender ids |
| `server/src/services/email/mail-entitlement.service.ts` | Mail addon/provider entitlement rules |
| `server/src/services/email/mail-settings.store.ts` | Settings-backed tenant/routing/shared/user config |
| `server/src/services/email/mail-sender-routing.service.ts` | Platform identity, sender listing, resolution hierarchy |
| `server/src/services/email/mail-delivery.service.ts` | Centralized delivery engine, templates, validation, quota, logs, retry |
| `server/src/routes/mail.routes.ts` | `/api/mail/*` API |
| `server/src/tests/mail-hybrid.test.ts` | 20 automated tests (entitlements, routing hierarchy, central engine) |
| `server/src/tests/mail-hybrid-security.test.ts` | 6 automated route/security/cipher-health/module integration tests |
| `CMS/src/components/email/mail-sender-select.tsx` | Reusable module sender selector (`GET /api/mail/senders`, "Set as default", 44px/16px a11y) |
| `CMS/src/components/email/module-email-send-dialog.tsx` | Reusable module email compose dialog (supports locked recipient & custom endpoints) |
| `CMS/src/components/email/tenant-mail-settings.tsx` | Tenant admin mail console |
| `CMS/src/app/(workspace)/tenant/mail-settings/page.tsx` | Tenant mail settings page |
| `CMS/src/components/email/mail-preferences-card.tsx` | User sender preference card |
| `docs/MAIL_*.md`, `docs/HYBRID_MAIL_ARCHITECTURE.md` (15 docs) | Audit, architecture, matrices, API, tests, readiness |

## 2. Modified files

| File | Change |
|---|---|
| `server/src/services/settings/settings-registry.ts` | Added `mail.tenant_settings`, `mail.module_routing`, `mail.shared_mailboxes` (TENANT), `mail.user_preferences` (USER) |
| `server/src/index.ts` | Mounted `/api/mail` and `/api/v1/mail` |
| `server/src/services/factories/mailer.factory.ts` | `cc`/`bcc` support in `MailerSendOptions` (SMTP + Resend) |
| `server/src/routes/email.routes.ts` | `/send` delegates to `sendMail`; `/status` reports platform default + addon state |
| `server/src/routes/user-email-accounts.routes.ts` | New hybrid entitlement gates (OAuth authorize, create, update, `assertAccountAddonEntitled`); `detectListedMailProvider` gmail → `email-box`; duplicate connection guard |
| `server/src/routes/user-email-features.routes.ts` | `resolveOwnedEntitledAccount` uses `checkAccountMailboxEntitlement` |
| `server/src/services/sales-proposal.service.ts` | `dispatchProposalEmail` routed through `sendMail({ sourceModule: "crm" })` |
| `server/src/services/email/user-email-crypto.service.ts` | Added `inspectAccountCredentialHealth` to detect undecryptable stored credentials safely |
| `server/src/services/email/mail-sender-routing.service.ts` | Down-ranks undecryptable accounts to `reauth_required` / `selectable: false` |
| `server/src/routes/mail.routes.ts` | `GET /tenant-settings` returns `tenantUsers` + cipher-health statuses; `PUT /shared-mailboxes` enforces tenant membership (`400 INVALID_SHARED_MAILBOX_USER`) |
| `server/src/lib/hrm-permissions-catalog.ts` | Added `email.view`, `email.send`, `email.manage`, `email.logs.view`, `mail.routing.manage` seeds |
| `server/src/routes/crm.routes.ts` | Proposal send forwards `senderId`/`requestedSenderId` + actor context; propagates error status/code |
| `server/src/services/hr-workflow-email.service.ts` | 24 HR workflow emails routed through `sendMail` (inline rendered template) |
| `server/src/routes/invoices.routes.ts` | Shared `buildInvoicePdfForSale`; added `POST /:id/send` (`sourceModule: "finance"`) + receipt dispatch on `POST /:id/payments` |
| `server/src/routes/hr-payroll.routes.ts`, `server/src/services/paydesk-payroll.service.ts`, `server/src/routes/paydesk-payroll.routes.ts` | Exported `generatePayslipPdfBuffer`; confidential payslip email dispatch (`CONFIDENTIAL_PAYSLIP_RECIPIENT` 403 lock, real PDF attachment, honest failure status) |
| `server/src/routes/purchases.routes.ts`, `server/src/routes/projects.routes.ts`, `server/src/routes/helpdesk.routes.ts`, `server/src/routes/hr-training.routes.ts`, `server/src/routes/hr-performance.routes.ts` | Added `POST /:id/send`, `POST /:id/send-update`, `POST /tickets/:id/email-update`, `POST /sessions/:id/notify`, `POST /reviews/:id/notify` via `sendMail` |
| `server/src/services/video-conferencing/conferencing-invitation.service.ts`, `server/src/services/video-conferencing/conferencing-orchestrator.service.ts` | Routed external meeting ICS invites via `sendMail({ sourceModule: "calendar" })` (preserving legacy `testTransport` mock fallback and stripping `hostUrl`) |
| `CMS/src/components/email/mailbox-client.tsx` | Empty `/email` Default Mail ready banner & `Compose via Default Mail` (`accountId=""`) + updated provider copy |
| `CMS/src/components/email/mail-compose-modal.tsx` | From sender dropdown, `accountId=""` Default Mail support, status/notices, "Set as default", unified `/mail/send`, 44px/16px a11y labels |
| `CMS/src/components/email/mail-preferences-card.tsx` | Explicit `htmlFor`/`id`/`name`, 44px/16px select/button controls, reconnect warning notice |
| `CMS/src/components/email/tenant-mail-settings.tsx` | 44px/16px controls, labeled filters/selects, `tenantUsers` member quick-pick in Shared Mailboxes |
| `CMS/src/app/(workspace)/tenant/mail-settings/page.tsx` | Updated `usePermissions()` guard (`email.manage`, `mail.manage`, `communication.email.manage`, `tenant.settings.manage`, `tenant.integrations.manage`) |
| `CMS/src/components/email/email-quick-connect.tsx` | Add-on copy updated (no free external providers) |
| `CMS/src/lib/email-provider-presets.ts` | All external providers require `email-box` or provider add-on |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` | Default Mail inclusion banner + live `/user/email-accounts` status badges (`Connected (N)`, `Reconnect Needed`, `Default Mail Still Works Free`) |
| `CMS/src/components/proposals/send-proposal-dialog.tsx`, `CMS/src/app/(workspace)/crm/page.tsx`, `invoices/page.tsx`, `purchases/page.tsx`, `me/helpdesk/page.tsx`, `hr/payroll/payslips/page.tsx`, `components/projects-addon/projects-addon-workspace.tsx`, `components/meetings/VideoConferencingSchedulerPanel.tsx` | Wired `<MailSenderSelect>` / `<ModuleEmailSendDialog>` across business modules (replacing raw `mailto:` in CRM Contacts) |
| `CMS/src/app/(workspace)/settings/email-accounts/page.tsx` | Mounted `MailPreferencesCard` |
| `CMS/src/nav/tenant-sidebar.ts`, `CMS/src/nav/registry.ts`, `CMS/src/lib/routes.ts` | Added `/tenant/mail-settings` navigation |

## 3. Classification summary

### Existing and verified
- Mail module data models and existing provider adapters (`UserEmailAccount` family, OAuth/Graph/IMAP/POP3/SMTP adapters, encryption, tests).
- Existing `SettingsService`, `MailerFactory`, `checkTenantEntitlement`, tenant isolation extension/proxy.
- Existing mail regression tests: 46/46 pass.

### Automated, static & live localhost verification

- Central `MailDeliveryService`, routing, entitlements, and security/module tests: **`mail-hybrid.test.ts` (20/20)** + **`mail-hybrid-security.test.ts` (6/6)** + **`video-conferencing-ecosystem.test.ts` (6/6)** + 7 prior mail suites (**46/46**) = **10/10 files, 78/78 tests passed** (mocked/unit/Express integration tests).
- Additional modules integrated into `sendMail` (`business` classification): Finance Invoices & Payment Receipts (`invoices.routes.ts`), Payroll Confidential Payslips (`paydesk-payroll.service.ts`, `paydesk-payroll.routes.ts`), Procurement POs (`purchases.routes.ts`), Helpdesk (`helpdesk.routes.ts`), Projects (`projects.routes.ts`), HR Training (`hr-training.routes.ts`), HR Performance (`hr-performance.routes.ts`), CRM Contacts (`crm/page.tsx`), Video Conferencing / Calendar ICS invites (`conferencing-invitation.service.ts`).
- Cipher-health enforcement (`REAUTH_REQUIRED` down-ranked to `selectable: false`), shared mailbox tenant user validation (`400 INVALID_SHARED_MAILBOX_USER`), explicit DENY precedence, duplicate mailbox `409`, attachment count/size validation (`ATTACHMENT_LIMIT_EXCEEDED`, `ATTACHMENT_TOO_LARGE`, `ATTACHMENT_TOTAL_TOO_LARGE`), and confidential payslip recipient enforcement (`403 CONFIDENTIAL_PAYSLIP_RECIPIENT`) verified via automated tests.

### Live localhost browser verification (Chrome DevTools MCP & Playwright MCP)

- `/settings/email-accounts` (`employee@masterhrms.com`): `REAUTH_REQUIRED` badges + live `/api/mail/senders?module=general` returning `selectable: false` for undecryptable accounts and `selectable: true` for `MasterHRMS Default Mail`; DevTools form/label issues reduced from 2+14 to **0**; **0** console errors.
- `/email` (`Sarah HR Lead` empty mailbox state): `"MasterHRMS Default Mail is ready"` banner + `"Compose via Default Mail"` opens `<MailComposeModal accountId="" />` with `MasterHRMS Default Mail · support@webfamily.in`; **0** console errors.
- `/me/helpdesk` & `/me/projects` & `/me/calendar`: `<ModuleEmailSendDialog>` (`helpdesk`, `projects`) and `<MailSenderSelect module="calendar" />` inside `VideoConferencingSchedulerPanel` (on adding an external guest) rendered and queried `/api/mail/senders` with HTTP `200` and **0** console errors.
- Role isolation verified live: non-admin sessions blocked cleanly from `/tenant/mail-settings` (redirect) and `/tenant/addon` (`HTTP 403 Access Denied` UI) as well as `/api/invoices` & `/api/crm/leads` (`403`).

### Pending / not verified live

- Tenant Owner / Super Admin interactive walkthrough of `/tenant/addon` and `/tenant/mail-settings` (verified statically and via API integration tests; unattended admin credentials not used through interactive login).
- Pre-existing legacy `lib/email.ts` transactional helpers (password reset, OTP, billing lifecycle), `todo-notification.service.ts`, pre-existing `newsletter.service.ts` stub, `external-gateways.service.ts`, and `GET /api/hr/zoom-meetings` (`500` observed on `/me/zoom-meetings`).
- Live external provider (Gmail, Outlook, Zoho, Yahoo, iCloud, custom IMAP/SMTP) and live production SMTP dispatch (requires authorized external test credentials).
- Distributed rate limiter (current limiter in `mail.routes.ts` is process-local in-memory) and scheduled send for platform/shared senders.
- Schema normalization (`MAIL_DATABASE_CHANGE_PROPOSAL.md` — proposal only; awaiting approval).

## 4. Behavioural changes to note

1. **External mailbox connections now require an add-on.** Gmail, IMAP, POP3, SMTP, Yahoo, GoDaddy/Hostinger/Titan previously free paths now require `email-box` (or provider add-on for Outlook/Zoho/iCloud). Existing accounts remain stored; sends return `MAIL_ADDON_REQUIRED` until entitled.
2. **`POST /api/email/send`** now routes through `sendMail`: no tenant-smtp fallback as before unless tenant default points to an entitled account; uses platform default mail otherwise.
3. **HR workflow emails** now use platform default identity + tenant display name/signature (previously tenant/global SMTP From). Same templates/toggles/branding variables.
4. **CRM proposal emails** now use sender routing + platform default mail (previously `MailerFactory` TENANT scope); explicit `senderId` supported.

## 5. Verification results

- `server` typecheck: **0 errors**
- `CMS` typecheck: **0 errors**
- `server` compiled `dist/` updated cleanly (`npx tsc`)
- `mail-hybrid.test.ts` (20/20) + `mail-hybrid-security.test.ts` (6/6) + `video-conferencing-ecosystem.test.ts` (6/6) + 7 prior mail suites (46/46): **10/10 files, 78/78 tests passed**
- Live dev runtime verified via Chrome DevTools MCP & Playwright MCP across `/settings/email-accounts`, `/email`, `/me/helpdesk`, `/me/projects`, `/me/calendar`, `/tenant/addon` (403 non-owner guard), `/tenant/mail-settings` (redirect guard)
- Note: `npm run build` in `server` hits Windows `EPERM` during `prisma generate` while the live dev server PID `46100` locks `query_engine-windows.dll.node`; `prisma/schema.prisma` is unchanged.
- No database migration, no production data change, no git commit or push.
