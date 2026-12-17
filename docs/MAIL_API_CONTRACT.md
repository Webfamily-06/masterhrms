# MASTERHRMS — Mail API Contract (Hybrid Mail)

Base URL: `/api/mail` (also mounted at `/api/v1/mail`).
Auth: `Authorization: Bearer <JWT>` (standard app auth; `requireAuth` + `resolveTenantContext`).
All responses are JSON; `Content-Type: application/json` unless noted.

## 1. `GET /api/mail/senders`

Query: `module` (optional, default `general`).

Response 200:
```json
{
  "success": true,
  "module": "finance",
  "senders": [
    {
      "id": "platform",
      "kind": "platform",
      "email": "no-reply@masterhrms.com",
      "name": "Acme Corp",
      "label": "MasterHRMS Default Mail",
      "provider": "platform_default",
      "status": "connected",
      "selectable": true,
      "isPlatformDefault": true,
      "entitled": true,
      "isDefault": true,
      "notice": "Sent through the MasterHRMS default mail service."
    },
    {
      "id": "account:5f2c...",
      "kind": "account",
      "email": "sales@company.com",
      "name": "Sales Mailbox",
      "label": "Sales Mailbox",
      "provider": "microsoft",
      "status": "auth_expired",
      "selectable": false,
      "entitled": true,
      "isPlatformDefault": false,
      "accountId": "5f2c...",
      "notice": "Connection expired — reconnect this mailbox."
    }
  ],
  "defaultSenderId": "platform",
  "preferences": { "defaultSenderId": "account:5f2c..." },
  "mailAddon": {
    "entitled": true,
    "unlockedBy": "email-box",
    "activeAddons": ["email-box"],
    "universalAddonSlug": "email-box"
  },
  "platformDefault": {
    "available": true,
    "configured": true,
    "provider": "smtp",
    "fromEmail": "no-reply@masterhrms.com",
    "fromName": "Acme Corp"
  },
  "quota": { "dailyQuota": 500 },
  "modules": ["finance", "crm", "recruitment", "hr", "..."]
}
```

Statuses: `connected`, `syncing`, `disconnected`, `auth_expired`, `reauth_required`, `sync_failed`, `connection_failed`, `not_configured`, `unavailable`.

## 2. `POST /api/mail/send`

Content types: `application/json` or `multipart/form-data` (fields `to`, `cc`, `bcc`, `subject`, `text`/`body`, `html`, `requestedSenderId`, `sourceModule`, `idempotencyKey`, `replyTo`, files in `attachments`). JSON attachments: `[{ filename, contentType, contentBase64 }]`.

Request body (JSON):
```json
{
  "to": ["customer@example.com"],
  "cc": [],
  "bcc": [],
  "subject": "Invoice INV-1001",
  "text": "Plain text body",
  "html": "<p>Optional HTML body</p>",
  "templateId": "optional-tenant-event-key-or-system-id",
  "templateVariables": { "customer_name": "Ada" },
  "sourceModule": "finance",
  "sourceResourceId": "inv-1001",
  "requestedSenderId": "platform",
  "replyTo": "billing@acme.test",
  "idempotencyKey": "invoice-1001-v1",
  "attachments": [{ "filename": "invoice.pdf", "contentType": "application/pdf", "contentBase64": "JVBERi0..." }]
}
```

Notes:
- `requestedSenderId` (or alias `senderId`) is optional; omitted → sender hierarchy.
- `classification` is forced to `business` on this endpoint. Transactional is internal-only.
- `Idempotency-Key` header is accepted as an alternative to body `idempotencyKey` (120 chars max).
- Requires mail-send permission (`email.send`, `mail.send`, `communication.email.send`, `hrm.manage` or elevated role) with explicit DENY precedence.
- Attachments: max 5, 15 MB each, 20 MB combined.

Response 200:
```json
{
  "success": true,
  "deliveryId": "uuid",
  "messageId": "<provider-message-id>",
  "status": "SENT",
  "classification": "business",
  "sender": {
    "id": "platform",
    "kind": "platform",
    "email": "no-reply@masterhrms.com",
    "name": "Acme Corp",
    "provider": "platform_default",
    "source": "platform_default"
  },
  "requestedSenderId": null,
  "fallbackApplied": false,
  "warning": null,
  "recipients": { "to": ["customer@example.com"], "cc": [], "bcc": [] },
  "subject": "Invoice INV-1001",
  "sourceModule": "finance",
  "sourceResourceId": "inv-1001"
}
```
Idempotent replay includes `"idempotentReplay": true`.

### Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `RECIPIENT_REQUIRED`, `INVALID_RECIPIENT`, `RECIPIENT_LIMIT_EXCEEDED`, `INVALID_REPLY_TO`, `MAIL_TEMPLATE_NOT_FOUND`, `ATTACHMENT_LIMIT_EXCEEDED`, `ATTACHMENT_TOO_LARGE`, `ATTACHMENT_TOTAL_TOO_LARGE`, `INVALID_ATTACHMENT` | Validation |
| 401 | (auth middleware) | Missing/invalid session |
| 403 | `MAIL_SEND_FORBIDDEN`, `MAIL_SENDER_NOT_AUTHORIZED`, `MAIL_ADDON_REQUIRED` | Permission / sender security / entitlement |
| 404 | `MAIL_TEMPLATE_NOT_FOUND`, `MAIL_DELIVERY_NOT_FOUND` | Not found |
| 409 | `MAIL_DUPLICATE_REQUEST`, `MAIL_ALREADY_DELIVERED`, `MAIL_RETRY_NOT_AVAILABLE` | Idempotency/retry conflicts |
| 424 | `MAIL_REAUTH_REQUIRED` | Mailbox connection expired / reconnect needed |
| 429 | `MAIL_QUOTA_EXCEEDED`, `MAIL_RATE_LIMITED` | Daily quota or rate limit |
| 502 | `MAIL_DELIVERY_FAILED` | Provider dispatch failed (details include `deliveryId`, `provider`) |
| 503 | `MAIL_GATEWAY_NOT_CONFIGURED` | No sender available and platform mail not configured |

Error body: `{ success: false, error: "...", code: "MAIL_...", ...details }` (e.g. `deliveryId`, `requiredAddon`, `accountStatus`).

## 3. Tenant administration

All require admin permission (explicit DENY first; grants for `email.manage`, `mail.manage`, `communication.email.manage`, `tenant.settings.manage`, `tenant.integrations.manage`, `hrm.manage`; or admin roles `super_admin`, `tenant_admin`, `workspace_admin`, `admin`, `administrator`, `owner`).

### `GET /api/mail/tenant-settings`
Returns:
```json
{
  "success": true,
  "settings": { "defaultSender": { "kind": "platform" }, "fromDisplayName": "Acme Corp", "replyTo": "...", "signatureHtml": "...", "dailyQuota": 500 },
  "moduleRouting": { "finance": { "kind": "shared", "mailboxId": "mb_1" } },
  "sharedMailboxes": [ /* SharedMailboxConfig[] */ ],
  "modules": ["finance", "..."],
  "defaultMail": { "available": true, "configured": true, "provider": "smtp", "fromEmail": "...", "fromName": "..." },
  "mailAddon": { "entitled": false, "unlockedBy": null, "activeAddons": [], "universalAddonSlug": "email-box" },
  "connectedAccounts": [
    { "id": "...", "userId": "...", "email": "...", "displayName": "...", "provider": "microsoft", "status": "REAUTH_REQUIRED", "statusMessage": "Stored email credentials could not be decrypted...", "tokenExpiresAt": null, "lastTestedAt": null, "lastSyncedAt": null, "isDefault": true }
  ],
  "tenantUsers": [
    { "userId": "...", "fullName": "Alex Rivera", "email": "employee@masterhrms.com" }
  ]
}
```
Note: `connectedAccounts[].status` reflects live `inspectAccountCredentialHealth(acc)` cipher checks so undecryptable accounts report `REAUTH_REQUIRED` rather than `CONNECTED`. `tenantUsers` provides an authorized same-tenant member directory for Shared Mailbox assignment.

### `PUT /api/mail/tenant-settings`
Body: `{ "settings": TenantMailSettings }` (or the settings object directly).
Validation: `defaultSender` account must exist in tenant + provider entitled; `shared` mailbox must exist; Reply-To valid email; display name sanitized; quota 1–100000. Returns `{ success: true, settings }`.

### `PUT /api/mail/module-routing`
Body: `{ "moduleRouting": { "finance": { "kind": "account", "accountId": "..." }, "crm": { "kind": "platform" } } }`.
Returns `{ success: true, moduleRouting }`.

### `PUT /api/mail/shared-mailboxes`
Body: `{ "sharedMailboxes": [SharedMailboxConfig] }` (or bare array).
Every entry: `id` (unique, ≤80), `accountId` (must exist in tenant), `email` (valid), optional `displayName`, `provider`, `authorizedUserIds` (validated against active tenant members via `Profile`/`UserRoleAssignment`/`Employee`; foreign/unknown IDs return `400 INVALID_SHARED_MAILBOX_USER`), `authorizedRoles`, `enabled`. Provider must be entitled. Returns `{ success: true, sharedMailboxes }`.

## 4. User preferences

### `GET /api/mail/preferences`
Returns `{ success: true, preferences: { defaultSenderId?, moduleSenders? } }`.

### `PUT /api/mail/preferences`
Body: `{ "defaultSenderId": "platform" | "account:<id>" | "shared:<id>", "moduleSenders": { "finance": "account:<id>" } }`.
Every sender id must be currently selectable for the caller (`400 MAIL_SENDER_NOT_AVAILABLE` otherwise). Empty/omitted clears. Returns `{ success: true, preferences }`.

## 5. Delivery logs

### `GET /api/mail/deliveries?limit=25&status=SENT|FAILED&module=finance`
Admin (delivery-log permission: `email.manage`, `mail.manage`, `email.logs.view`, `mail.logs.view`, `tenant.audit-logs.view`, `tenant.settings.manage`, `tenant.integrations.manage`, `hrm.manage` or admin roles) sees tenant-wide; other users see only own deliveries (`actorId === userId`). `limit` clamped 1–100.
Returns `{ success: true, deliveries: MailDeliveryRecord[], total, limit, scope: "tenant"|"own" }`.
Record fields: `id, tenantId, status, eventType, classification, sourceModule, sourceResourceId, senderId, senderKind, senderEmail, senderName, senderSource, requestedSenderId, fallbackApplied, warning, to[], cc[], bcc[], subject, provider, messageId, error, retryCount, createdAt, processedAt, actorId`.

### `GET /api/mail/deliveries/:id`
Returns `{ success: true, delivery }`; non-admins only own deliveries.

### `POST /api/mail/deliveries/:id/retry`
Admin or delivery owner + mail send permission. Reuses delivery record; increments `retryCount`; re-resolves sender & entitlement. Returns a `SendMailResult` with the same `deliveryId`. Errors: `MAIL_ALREADY_DELIVERED` (409), `MAIL_RETRY_NOT_AVAILABLE` (409, body not retained), provider errors as above.

## 6. `GET /api/mail/resolve-sender?module=finance&senderId=...`
Debug/preview helper. Returns `{ success: true, sender, source, fallbackApplied, warning }`. Errors as `MAIL_SENDER_NOT_AUTHORIZED` / `MAIL_ADDON_REQUIRED`.

## 7. Legacy `POST /api/email/send`
Now delegates to `sendMail` (business classification). Accepts existing body fields `to/recipients, subject, body/content` plus optional `requestedSenderId/senderId, idempotencyKey, sourceModule, sourceResourceId, replyTo`. Response retains `success, messageId, accepted, to, subject` and adds `deliveryId, sender, fallbackApplied, warning`.

## 8. `GET /api/email/status`
Returns platform default identity status + external addon entitlement summary:
```json
{
  "configured": true,
  "host": "smtp.platform.test",
  "fromEmail": "no-reply@masterhrms.com",
  "provider": "SMTP",
  "defaultMail": true,
  "externalMailAddons": { "entitled": false, "unlockedBy": null, "activeAddons": [] }
}
```

## 9. Module business-email routes wired to `sendMail`

All routes below accept optional `requestedSenderId` / `senderId` (re-resolved server-side via `MailSenderRoutingService`) and fall back automatically to MasterHRMS Default Mail:

| Module | Endpoint | Behavior & Security Notes |
|---|---|---|
| **Finance (Invoices)** | `POST /api/invoices/:id/send` | Generates PDF via `buildInvoicePdfForSale`, dispatches via `sendMail({ sourceModule: "finance" })` |
| **Finance (Receipts)** | `POST /api/invoices/:id/payments` | Optional `sendReceipt: true` emails payment receipt via `sendMail({ sourceModule: "finance" })` |
| **Payroll (Payslips)** | `POST /api/payroll/suite/payslips/:id/remind`, `/send` | Generates real PDF via `generatePayslipPdfBuffer`; rejects email override mismatches with `403 CONFIDENTIAL_PAYSLIP_RECIPIENT` |
| **Procurement (POs)** | `POST /api/purchases/:id/send` | Sends vendor PO communication via `sendMail({ sourceModule: "procurement" })` |
| **Helpdesk** | `POST /api/helpdesk/tickets/:id/email-update` | Sends requester/agent ticket update via `sendMail({ sourceModule: "helpdesk" })` |
| **Projects** | `POST /api/projects/:id/send-update` | Sends project status email via `sendMail({ sourceModule: "projects" })` |
| **Training & LMS** | `POST /api/hr/training/sessions/:id/notify` | Sends participant training notification via `sendMail({ sourceModule: "training" })` |
| **Performance** | `POST /api/hr/performance/reviews/:id/notify` | Sends appraisal/review notification via `sendMail({ sourceModule: "performance" })` |
| **Video Conferencing** | `ConferencingInvitationService.sendExternalInvitations` | Dispatches external calendar ICS invite emails via `sendMail({ sourceModule: "calendar" })` without exposing `hostUrl` |
