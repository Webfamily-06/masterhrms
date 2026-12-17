# MASTERHRMS — Current Mail Architecture (As-Built)

**Date:** 2026-12-17

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ CMS (Next.js 16)                                                              │
│                                                                               │
│  Webmail ──► MailComposeModal                                                 │
│    ├─ From dropdown ◄── GET /api/mail/senders?module=...                      │
│    ├─ own account sender ──► POST /api/user/email-accounts/:id/send          │
│    └─ platform / other / shared sender ──► POST /api/mail/send               │
│                                                                               │
│  Settings → Email Accounts  ──► MailPreferencesCard ◄──► /api/mail/preferences│
│  Tenant → Mail Settings     ──► TenantMailSettings UI                         │
│       ├─ GET/PUT /api/mail/tenant-settings                                    │
│       ├─ PUT     /api/mail/module-routing                                     │
│       ├─ PUT     /api/mail/shared-mailboxes                                   │
│       └─ GET     /api/mail/deliveries, POST .../:id/retry                     │
│                                                                               │
│  Add-ons Marketplace  ── Default Mail banner + existing addon storefront      │
└──────────────────────────────┬────────────────────────────────────────────────┘
                               │ HTTPS /api (dev rewrite → 127.0.0.1:4000)
                               ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│ Express server (requireAuth → resolveTenantContext on /api/mail)              │
│                                                                               │
│  routes/mail.routes.ts            routes/email.routes.ts (delegates /send)    │
│  routes/crm.routes.ts (proposal)  routes/user-email-accounts.routes.ts        │
│                                                                               │
│  services/email/mail-delivery.service.ts   ← centralized business send       │
│    ├─ mail-sender-routing.service.ts       (hierarchy + platform identity)    │
│    ├─ mail-settings.store.ts               (Setting group "mail")             │
│    ├─ mail-entitlement.service.ts          (addon/provider rules)             │
│    ├─ mail-oauth.service.ts                (OAuth provider adapters)          │
│    ├─ user-mail-client.service.ts          (SMTP/IMAP/POP3)                   │
│    └─ factories/mailer.factory.ts          (platform SMTP / Resend)           │
│                                                                               │
│  services/hr-workflow-email.service.ts  ──► sendMail({ sourceModule: hr/... })│
│                                                                               │
│  Primary persistence: PostgreSQL (Prisma)                                     │
│    ├─ UserEmailAccount / UserEmail*  (existing mailbox data + credentials)    │
│    ├─ Setting (group "mail")         (tenant + user mail configuration)       │
│    └─ OutboxEvent                    (delivery log rows entityType MAIL_DELIVERY)│
└───────────────────────────────────────────────────────────────────────────────┘
```

## 1. New services

| Service | File | Responsibility |
|---|---|---|
| Types & contract | `server/src/services/email/mail-hybrid.types.ts` | `SendMailInput`, `SendMailResult`, `MailSenderOption`, `SenderRef`, `TenantMailSettings`, `ModuleRouting`, `SharedMailboxConfig`, `UserMailPreferences`, `MailDeliveryError`, validators (`isValidEmail`, `sanitizeHeaderValue`, `parseSenderId`, `senderRefToId`) |
| Entitlements | `server/src/services/email/mail-entitlement.service.ts` | `getTenantMailAddonState`, `checkMailboxProviderEntitlement`, `checkAccountMailboxEntitlement`, `resolveAccountProvider`, `requiredAddonForProvider`, `isDefaultMailAvailable` |
| Settings store | `server/src/services/email/mail-settings.store.ts` | Tenant settings, module routing, shared mailboxes, user preferences via `SettingsService`; sanitizers; shared mailbox authorization check |
| Sender routing | `server/src/services/email/mail-sender-routing.service.ts` | `resolvePlatformMailIdentity`, `listAvailableSenders`, `resolveSenderForSend`, status mapping |
| Delivery engine | `server/src/services/email/mail-delivery.service.ts` | `sendMail`, `retryMailDelivery`, `listMailDeliveries`, `getMailDeliveryById`, template rendering, validation, quota, rate/idempotency helpers, HTML sanitization |
| API router | `server/src/routes/mail.routes.ts` | `/api/mail/*` endpoints (mounted at `/api/mail` and `/api/v1/mail`) |

## 2. Settings keys added (`server/src/services/settings/settings-registry.ts`, group `mail`)

| Key | Scope | Type | Purpose |
|---|---|---|---|
| `mail.tenant_settings` | TENANT | json | `defaultSender`, `fromDisplayName`, `replyTo`, `signatureHtml`, `dailyQuota` |
| `mail.module_routing` | TENANT | json | `{ finance: SenderRef, crm: SenderRef, ... }` |
| `mail.shared_mailboxes` | TENANT | json | array of `SharedMailboxConfig` |
| `mail.user_preferences` | USER | json | `{ defaultSenderId, moduleSenders }` |

No Prisma schema change or migration was required.

## 3. Delivery logging

`OutboxEvent` rows with `entityType = "MAIL_DELIVERY"` and `eventType = "MAIL_DELIVERY_BUSINESS" | "MAIL_DELIVERY_TRANSACTIONAL"`.

Lifecycle: `PENDING` → `SENT` | `FAILED` (retry increments `retryCount`, reuses same row via internal `_reuseDeliveryId`). Payload stores classification, module, source resource, resolved sender + source, requested sender, fallback/warning, recipients, subject, template id, attachment metadata (no content), provider/messageId, bounded body copy for retry, and final `result`.

Idempotency: `eventId = "m:" + sha256(tenantId:idempotencyKey).slice(0,62)`; duplicate requests return the original successful result with `idempotentReplay: true`.

## 4. Dispatch paths

- **Platform default sender (`id: "platform"`)** — `MailerFactory.sendMail({ scope: "PLATFORM" })` using platform `email` settings/env (`SMTP_*` or `resend`). From address is always the platform identity; tenant may set display name, Reply-To and signature.
- **Connected account / shared mailbox** — same flow as existing `POST /api/user/email-accounts/:id/send`: decrypt with `resolveMailOAuthPayloadForAccount`, then `MailOAuthService.sendOAuthMail` for OAuth accounts or `UserMailClientService.sendSmtp` for password accounts. Re-checks addon entitlement and connection status on every send.

## 5. Entitlement gating (as-built)

- Default Mail: always entitled (`email-box` not required).
- External mailbox provider:
  - `email-box` active → unlocks all providers.
  - `outlook-mail` → Microsoft/Outlook only.
  - `zoho-mail` → Zoho only.
  - `icloud-mail` → iCloud only.
  - Otherwise → `403 ADDON_NOT_ENTITLED` with `requiredAddon`.
- Enforced in: `mail.routes.ts`, updated `user-email-accounts.routes.ts` (OAuth authorize, account create/update, `assertAccountAddonEntitled`), `user-email-features.routes.ts` (`resolveOwnedEntitledAccount`), and UI presets (`email-provider-presets.ts`) + quick-connect copy.

## 6. Frontend changes

- `CMS/src/components/email/mail-compose-modal.tsx` — From dropdown listing platform default + owned accounts + authorized shared mailboxes with status/notice; "Set as default"; unified sends via `POST /api/mail/send` when the selected sender is not the open mailbox account; account-direct sends keep existing drafts/undo/scheduled behavior.
- `CMS/src/components/email/mail-preferences-card.tsx` — user preferred sender + per-module overrides; mounted on `/settings/email-accounts`.
- `CMS/src/components/email/tenant-mail-settings.tsx` + `CMS/src/app/(workspace)/tenant/mail-settings/page.tsx` — tenant admin console (Connected Accounts, Default Sender, Module Routing, Shared Mailboxes, Delivery Logs + retry, Security & Permissions).
- Navigation: `CMS/src/nav/tenant-sidebar.ts`, `CMS/src/nav/registry.ts`, `CMS/src/lib/routes.ts` (`/tenant/mail-settings`).
- `CMS/src/components/addons/tenant-addon-storefront.tsx` — Default Mail inclusion banner.

## 7. Integrations migrated

- `server/src/routes/email.routes.ts` — `/api/email/send` delegates to `sendMail` (business), `/api/email/status` reports platform default identity + addon state.
- `server/src/services/sales-proposal.service.ts` — `dispatchProposalEmail` uses `sendMail({ sourceModule: "crm" })`; CRM route forwards `senderId/requestedSenderId` + actor context and propagates engine status codes.
- `server/src/services/hr-workflow-email.service.ts` — 24 HR workflow emails dispatch through `sendMail({ sourceModule: hr|recruitment|payroll })`; template toggles/branding/rendering retained.
- `server/src/routes/user-email-accounts.routes.ts` — duplicate mailbox connection guard; entitlement gates updated.
- `server/src/services/factories/mailer.factory.ts` — `cc` / `bcc` support added to `MailerSendOptions` (SMTP + Resend branches).

## 8. Still direct (not yet routed through the engine)

`server/src/lib/email.ts` transactional helpers (12 functions), `calendar-reminder.scheduler.ts`, `todo-notification.service.ts`, `subscription-lifecycle.service.ts`, `conferencing-invitation.service.ts`, `newsletter.service.ts` (pre-existing stub), `external-gateways.service.ts`, and any module without an existing email endpoint (invoices UI uses `mailto:` links; payroll/helpdesk/training/performance have no dedicated server email route identified in this audit).
