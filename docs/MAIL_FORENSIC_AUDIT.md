# MASTERHRMS — Hybrid Mail Phase 0 Forensic Audit

**Audit date:** 2026-12-17
**Repository:** `C:\Users\TSV Global Solutions\Documents\hrms` (branch `main`)
**Scope:** Existing Mail system — backend providers/routes/services, Prisma schema, addons/entitlements/RBAC, frontend mail UI, application-wide email usage, identity/deduplication, security, tests, prior documentation.
**Method:** Direct source inspection of the working tree. No database writes, no migrations, no production configuration changes were performed.

> Classification legend: **EXISTING_VERIFIED** (code inspected, tests/typecheck pass), **EXISTING_UNVERIFIED** (code present, live provider not exercised), **NEW** (added in this implementation), **MOCKED** (exercised only with mocks), **PENDING** / **BLOCKED**.

---

## 1. Existing Mail Module Inventory

### 1.1 Backend routes

| File | Lines (approx.) | Responsibility | Status |
|---|---|---|---|
| `server/src/routes/user-email-accounts.routes.ts` | ~1,930 | OAuth callback, provider catalog, account CRUD, incoming/outgoing tests, folders/messages, `POST /:id/send` (per-account send), sync | EXISTING_VERIFIED |
| `server/src/routes/user-email-features.routes.ts` | ~1,780 | Labels, rules, signatures, templates, contacts, scheduled sends, entity links, search, snooze/OOO | EXISTING_VERIFIED |
| `server/src/routes/email.routes.ts` | ~180 | `GET /api/email/status`, `POST /api/email/send` (legacy generic outbound) | EXISTING — delegated to engine (NEW) |
| `server/src/routes/hr-mail-templates.routes.ts` | ~816 | `TenantMailTemplate` CRUD/preview/test | EXISTING_VERIFIED |
| `server/src/routes/crm.routes.ts` (`/proposals/:id/send`) | — | Proposal/quotation email delivery | EXISTING — integrated (NEW) |

### 1.2 Backend services / libraries

- `server/src/services/email/mail-oauth.service.ts` — multi-provider OAuth (Google, Microsoft, Zoho, Yahoo), token refresh, `sendOAuthMail`.
- `server/src/services/email/microsoft-graph-mail.adapter.ts` — Graph Mail adapter (delta sync, send, folders, attachments).
- `server/src/services/email/user-mail-client.service.ts` — IMAP / POP3 / SMTP client + `sendSmtp` (nodemailer).
- `server/src/services/email/mail-cache.service.ts`, `mail-rules-and-search.service.ts`, `mail-background-worker.service.ts`, `mail-mime.helper.ts`, `user-email-crypto.service.ts`, `icloud-mail-config.service.ts`, `mail-status.types.ts`.
- `server/src/lib/email.ts` (~2,210 lines) — platform transactional functions: password reset, email verification, welcome, 2FA OTP/security, password changed, trial activated, subscription lifecycle, payment confirmation/rejection, calendar notification, todo notification. Uses direct `nodemailer` / `getDynamicEmailConfig` + `EmailOutboxService` (some double-send paths noted in prior audit).
- `server/src/services/factories/mailer.factory.ts` — pool-cached SMTP/Resend transport factory (`scope: PLATFORM | TENANT`), aligned sender/HELO handling.
- `server/src/services/email-outbox.service.ts` — outbox queue for `OutboxEvent` (`entityType = "EMAIL"`).
- `server/src/services/hr-workflow-email.service.ts` — 24 HR workflow auto-trigger emails via tenant/global SMTP.
- `server/src/services/sales-proposal.service.ts` (`dispatchProposalEmail`) — CRM proposal/quotation PDF + email via `MailerFactory.sendMail` (TENANT scope).
- `server/src/services/video-conferencing/conferencing-invitation.service.ts` — conferencing invitations via `MailerFactory`.
- `server/src/services/calendar-reminder.scheduler.ts`, `todo-notification.service.ts`, `subscription-lifecycle.service.ts` — direct transactional/notification senders.
- `server/src/middleware/hr-email-auto-trigger.middleware.ts` — response interceptor triggering `dispatchHrWorkflowEmail` for 24 HR events.
- `server/src/services/email/user-email-crypto.service.ts` + `server/src/lib/crypto-config.ts` — AES-256-GCM credential/token encryption with keyring/rotation.

### 1.3 Prisma models (existing)

Located in `server/prisma/schema.prisma` (~10,415 lines):

- `UserEmailAccount` (line ~7776) — per-user, tenant-scoped connected mailbox; encrypted incoming/SMTP secrets, OAuth metadata (`authMode`, `provider`, `authority`, `grantedScopes`, `externalSubjectId`, `verifiedMailboxEmail`, `tokenExpiresAt`), protocol/host config, `status` (`CONNECTED`, `SYNCING`, `AUTH_EXPIRED`, `REAUTH_REQUIRED`, `DISCONNECTED`, ...), sync/health fields, `isDefault`, storage/ooo/sync prefs.
- `UserEmailFolder`, `UserEmailMessage`, `UserEmailLabel`, `UserEmailRule`, `UserEmailSignature`, `UserEmailTemplate`, `UserEmailContact`, `UserEmailScheduledSend`, `UserEmailEntityLink`.
- `TenantMailTemplate` (line ~8479) — tenant templates keyed by `eventKey` + `module`.
- `OutboxEvent` (line ~6577) — `tenantId`, unique `eventId` (VarChar 64), `eventType`, `entityType`, `entityId`, `actorId`, JSON `payload`, `status`, `retryCount`, `error`, timestamps. Reused for delivery logs with `entityType = "MAIL_DELIVERY"`.
- `Setting` / `SettingSecret` / `SettingAudit` — scoped (`PLATFORM`, `TENANT`, `USER`) settings store with encryption; `tenant-models.config.ts` classifies `Setting` as scoped tenant model and `OutboxEvent`/`UserEmailAccount` as direct tenant models.
- `Addon` / `TenantAddon` — addon catalog + tenant entitlement rows (`status`: active/trial/expired/..., `trialEndsAt`, `superAdminOverride`).
- `User`, `Employee`, `Tenant`, roles/permissions — identity and RBAC.

### 1.4 Frontend

- `CMS/src/app/(workspace)/email/page.tsx` + `CMS/src/components/email/mailbox-client.tsx` (~2,337 lines) — 3-pane webmail, folders, message reader, compose.
- `CMS/src/components/email/mail-compose-modal.tsx` (~800 lines) — rich composer (To/Cc/Bcc, subject, `RichEmailEditor`, attachments, drafts, undo send, scheduled send). **Before this work:** no sender selector — it always posted to `/user/email-accounts/:accountId/send` or `/scheduled-sends`.
- `email-quick-connect.tsx` + `CMS/src/lib/email-provider-presets.ts` — 10-provider connection catalog; previously `gmail`, `manual_imap`, `manual_pop`, GoDaddy/Hostinger/Titan/Yahoo were labeled **free**; Outlook/Zoho/iCloud were Pro add-ons.
- `CMS/src/app/(workspace)/settings/email-accounts/page.tsx` + `CMS/src/components/settings/user-email-accounts-settings.tsx` — personal mailbox connection settings.
- `CMS/src/app/(workspace)/tenant/mail-templates/page.tsx` — tenant email template editor.
- `CMS/src/components/addons/tenant-addon-storefront.tsx` — add-on marketplace UI.

### 1.5 Add-on catalog (existing)

- `email-box` (`ADDON-102`, active, $49/mo) — "Unified enterprise multi-mailbox workspace for IMAP, POP3, Gmail & Pro Mail add-ons."
- `outlook-mail` (`ADDON-103`, active, $49/mo), `zoho-mail` (`ADDON-139`, active, $49/mo), `icloud-mail` (`ADDON-138`, `coming_soon`, $49/mo).
- Pricing: `server/src/config/commerce-pricing.config.ts` (email-box, outlook-mail, zoho-mail, icloud-mail).
- Entitlements middleware: `server/src/middleware/entitlements.ts` (`checkTenantEntitlement`, `requireEntitlement`, `requireAddon`, `requireCoreModule`), evaluating super-admin bypass, core modules, `TenantModule`, `TenantAddon` (active/trial/expired, force_enabled/force_disabled overrides), and subscription plans.

---

## 2. Key Findings (Before This Implementation)

| # | Finding | Severity | Status after work |
|---|---|---|---|
| 1 | No platform "Default Mail Service" abstraction for business email; generic send required tenant-level SMTP configuration (`email.routes.ts`), and mailbox sending required a connected account. | High | **FIXED** — centralized engine + platform default sender |
| 2 | Gmail, IMAP, POP3, SMTP and Yahoo were free; hybrid rule requires *all* external mailbox connections to require a mail add-on while default mail is always available. | High | **FIXED** — `MailEntitlementService` + route/UI gates |
| 3 | No tenant default sender, module routing, or user preferred sender settings existed. | High | **FIXED** — `mail` settings group + admin/user APIs |
| 4 | Composer had no From/sender dropdown; no "set as my default sender". | High | **FIXED** — `MailComposeModal` dropdown + preferences card |
| 5 | No shared mailbox access model; mailbox ownership is strictly per-user (`UserEmailAccount.userId`). | Medium | **IMPLEMENTED** — shared mailbox definitions reference an existing account with explicit user/role authorization |
| 6 | No unified delivery log/retry API for business mail (only outbox queue for transactional `EMAIL`). | Medium | **FIXED** — `OutboxEvent` (`entityType = "MAIL_DELIVERY"`) + APIs |
| 7 | Multiple direct nodemailer paths bypassed any centralized interface (HR workflow, legacy `/api/email/send`, proposal service, transactional helpers, conferencing, calendar/todo notifications). | Medium | **PARTIAL** — HR workflow, `/api/email/send`, CRM proposals migrated; others classified pending |
| 8 | Duplicate mailbox connections for the same user+tenant+email were not rejected at creation. | Medium | **FIXED** — 409 `MAIL_ACCOUNT_ALREADY_EXISTS` guard |
| 9 | Prior docs claimed many models/features `NOT_IMPLEMENTED` that now exist in schema/services (labels, rules, signatures, templates, contacts, scheduled sends, entity links, background worker). | Low | Noted; this audit reflects current code |
| 10 | Live external provider delivery (Gmail/Outlook/Zoho/OAuth) was not exercised with real credentials. | — | **BLOCKED** — requires authorized test accounts |

---

## 3. Reusable Components Adopted

- Existing provider adapters: `UserMailClientService.sendSmtp`, `MailOAuthService.sendOAuthMail`, `resolveMailOAuthPayloadForAccount`.
- Existing platform/tenant transport: `MailerFactory.sendMail` (extended for `cc`/`bcc`), `getDynamicEmailConfig`, `resolveAlignedSender`, `resolveHeloDomain`.
- Existing settings infrastructure: `SettingsService.getGroup/setGroup` + `SETTINGS_REGISTRY`.
- Existing tenant isolation: `requireAuth` → `resolveTenantContext` (AsyncLocalStorage), dynamic Prisma proxy, `tenant-isolation.extension.ts`.
- Existing entitlement middleware: `checkTenantEntitlement`.
- Existing template registry: `AUTHORITATIVE_EMAIL_TEMPLATES`, `substituteTemplateVars`, `TenantMailTemplate`.
- Existing audit logging: `AuditService.logMutation`.

---

## 4. Recommended Approach (Adopted)

1. Add a centralized `MailDeliveryService` (unified send contract) with sender routing, entitlement validation, template rendering, validation, quota/rate limiting, idempotency, delivery logging and retry.
2. Reuse `Setting` group `mail` (registry keys) for tenant settings / module routing / shared mailboxes / user preferences — **no Prisma schema change required**.
3. Reuse `OutboxEvent` (`entityType = "MAIL_DELIVERY"`) for delivery records — **no migration required**.
4. Enforce hybrid entitlement rules in a single `MailEntitlementService` and update account routes + UI presets.
5. Integrate highest-value business flows (CRM proposal send, HR workflow emails, generic `/api/email/send`) through the engine.
6. Add sender dropdown + tenant mail admin page + user preferences card + marketplace clarity banner.
7. Add automated mocked unit tests and document all remaining gaps honestly.
