# MASTERHRMS — Hybrid Mail Architecture

**Date:** 2026-12-17

## 1. Objective

One centralized, secure, multi-tenant mail ecosystem that supports business email for every tenant **without requiring any external Mail add-on**, while keeping external provider integrations optional and add-on gated.

```
                 ┌──────────────────────────────────────────┐
                 │        Central Mail Delivery Engine      │
                 │   MailDeliveryService.sendMail(input)    │
                 └───────────────┬──────────────────────────┘
                                 │
     ┌───────────────────────────┼────────────────────────────┐
     │                           │                            │
┌────▼─────────────┐   ┌─────────▼─────────────┐   ┌─────────▼─────────────┐
│ MasterHRMS       │   │ Tenant sender routing │   │ Connected external     │
│ Default Mail     │   │ 1 explicit selection  │   │ mailboxes (addon)      │
│ (platform sender,│   │ 2 user preference     │   │ Gmail / Outlook /      │
│ always available)│   │ 3 module default      │   │ Zoho / SMTP / IMAP /   │
│                  │   │ 4 tenant default      │   │ POP3                   │
│                  │   │ 5 platform fallback   │   │                        │
└──────────────────┘   └───────────────────────┘   └────────────────────────┘
```

## 2. Concept separation

| Concept | Responsibility | Storage / Code |
|---|---|---|
| **A. User Identity Email** | Login identity, registration, invitations, verification, password reset, auth notifications | `User` / auth flows; **not** a mailbox connection |
| **B. Business Mailbox** | Customer comms, quotations, invoices, POs, recruitment, CRM, projects, helpdesk, HR comms | `UserEmailAccount` + `MailDeliveryService` + routing |
| **C. Platform Transactional Mail** | Password reset, OTP, account activation, invitations, security alerts, critical system notifications | Existing platform transactional infrastructure (`lib/email.ts` functions, `MailerFactory` platform scope, `EmailOutboxService`), independent of user mailboxes |

## 3. Core business rules

1. A tenant can send ordinary business email through the platform-configured Default Mail Service without purchasing an external Mail Add-on.
2. External mailbox connections (Gmail, Outlook, Zoho, SMTP, IMAP, POP3) are locked until an active mail add-on exists: `email-box` unlocks all; `outlook-mail` / `zoho-mail` / `icloud-mail` unlock their own provider.
3. Addon purchase ≠ provider connection ≠ user authorization. All three are checked independently on every send.
4. Transactional mail always uses platform policy sender identity. Business preferences (user/tenant sender, display name, Reply-To, signature) cannot override transactional sending.
5. Default Mail never impersonates a tenant domain or displays an unverified tenant address as the From address. Tenant can configure only: approved display name, Reply-To, signature, and daily quota.
6. A sender id supplied by the frontend is never trusted — every send re-resolves authorized senders server-side.
7. Unauthorized sender ids fail closed (403). Stale/disconnected preferences or defaults fall back down the hierarchy with an explicit warning recorded on the delivery.
8. Shared mailboxes reference an existing connected account and use explicit user-id/role authorization; they never create duplicate employee/user accounts.

## 4. Unified send contract (`SendMailInput`)

`tenantId`, `userId`, `actorEmail`, `isSuperAdmin`, `roles`, `sourceModule`, `sourceResourceId`, `to`, `cc`, `bcc`, `subject`, `text`, `html`, `templateId`, `templateVariables`, `attachments`, `requestedSenderId`, `classification` (`business` | `transactional`), `idempotencyKey`, `replyTo`, `skipSignature`.

Flow inside `sendMail`:
1. Validate tenant, recipients (dedupe, regex, max 50 To / 50 Cc / 20 Bcc), attachments (max 5 files, 15 MB each, 20 MB total).
2. Idempotency check via unique `eventId`.
3. Tenant daily quota check (default 500/day; override `mail.tenant_settings.dailyQuota`).
4. Resolve sender via hierarchy + policy.
5. Render template (`TenantMailTemplate` → `AUTHORITATIVE_EMAIL_TEMPLATES` → inline body) and sanitize outbound HTML.
6. Apply tenant signature (business only).
7. Create `OutboxEvent` (`MAIL_DELIVERY`, `PENDING`).
8. Dispatch platform default or connected account.
9. Update row `SENT`/`FAILED`; write audit log.
10. Return `SendMailResult` (deliveryId, messageId, sender + source, fallbackApplied, warning...).

Errors use `MailDeliveryError` with `{ code, status, details }` — e.g. `MAIL_SENDER_NOT_AUTHORIZED` (403), `MAIL_ADDON_REQUIRED` (403), `MAIL_GATEWAY_NOT_CONFIGURED` (503), `MAIL_QUOTA_EXCEEDED` (429), `MAIL_DELIVERY_FAILED` (502), `MAIL_REAUTH_REQUIRED` (424), `MAIL_DUPLICATE_REQUEST` (409), `MAIL_TEMPLATE_NOT_FOUND` (404).

## 5. Operational controls

- **Quota:** per-tenant daily delivery count from `OutboxEvent` (`MAIL_DELIVERY`, since 00:00 UTC).
- **Rate limiting:** in-memory sliding fixed-window in `mail.routes.ts` — 60 sends/min/user and 300 sends/min/tenant; returns `429 MAIL_RATE_LIMITED`. (Process-local — see residual risks.)
- **Idempotency:** `Idempotency-Key` header or `idempotencyKey` body field; DB unique `OutboxEvent.eventId`.
- **Retry:** `POST /api/mail/deliveries/:id/retry` re-resolves sender/entitlement fresh, reuses same record, increments `retryCount`. Requires retained body (body ≤ 200k chars; attachments are not retained for retry).
- **Delivery tracking:** records actual sender, source (`explicit|user_preference|tenant_module_default|tenant_default|platform_default`), requested sender, fallback/warning, provider, messageId, failure reason.
- **Audit:** `email.delivery_sent`, `email.delivery_failed`, `mail.tenant_settings_updated`, `mail.module_routing_updated`, `mail.shared_mailboxes_updated`, `mail.user_preferences_updated`.

## 6. Default Mail Service behaviour

- Available: `isDefaultMailAvailable()` always true; listed as sender `platform` for every caller.
- Configured when: SMTP `host + user + pass + fromEmail` (platform `email` settings or env) OR Resend `api_key + fromEmail`.
- Sender identity: platform From email + `platformIdentity.fromName` or tenant `fromDisplayName` (sanitized) ; Reply-To = tenant-configured Reply-To (validated) or platform `reply_to`; tenant signature appended for business mail.
- Remains available when external provider connection expires/disconnects (routing falls back to platform; explicit disconnected sender falls back with warning).
- Note: `resolveAlignedSender` in `MailerFactory` can align the actual SMTP envelope sender to the SMTP account for deliverability; the delivery record reports the resolved platform sender.

## 7. Add-on marketplace clarity

Storefront banner now states: MasterHRMS Default Mail included with every workspace; `email-box` unlocks all external mailbox connections; Outlook/Zoho/iCloud add-ons unlock their provider. Quick-connect presets reflect add-on requirement for Gmail/IMAP/POP3/SMTP/Yahoo/GoDaddy/Hostinger/Titan.

## 8. Deployment notes

- No schema migration required (existing `Setting` + `OutboxEvent`).
- New routes mounted in `server/src/index.ts` at `/api/mail` and `/api/v1/mail`.
- `CMS` reaches `/api/mail` via the same dev rewrite (`next.config.ts`) / Vercel service rewrite (`vercel.json`) used by other `/api` endpoints.
