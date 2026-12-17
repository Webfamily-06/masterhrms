# MASTERHRMS — Mail Sender Routing Matrix

**Date:** 2026-12-17

## 1. Resolution hierarchy (business mail)

Implemented in `server/src/services/email/mail-sender-routing.service.ts` → `resolveSenderForSend`.

| Priority | Source (`SenderResolutionSource`) | Where configured | On unavailable / stale |
|---|---|---|---|
| 1 | `explicit` — user-selected sender for this message | Composer From dropdown / `requestedSenderId` | Unknown/unauthorized id → **403 `MAIL_SENDER_NOT_AUTHORIZED`** (no fallback). Non-entitled → **403 `MAIL_ADDON_REQUIRED`**. Owned but disconnected/expired → fallback to next with `warning` + `fallbackApplied: true`. |
| 2 | `user_preference` — module override then global preference | `mail.user_preferences` (USER scope) via `/api/mail/preferences` | Skipped with warning; next authorized sender resolved |
| 3 | `tenant_module_default` | `mail.module_routing` (TENANT scope) | Skipped with warning |
| 4 | `tenant_default` | `mail.tenant_settings.defaultSender` | Skipped with warning |
| 5 | `platform_default` — MasterHRMS Default Mail | Platform `email` settings / env | If platform gateway unconfigured → **503 `MAIL_GATEWAY_NOT_CONFIGURED`** |

Transactional (`classification: "transactional"`): always `platform_default`; explicit non-platform requests are ignored with a warning; no tenant signature/display-name/Reply-To override.

## 2. Sender id format

| Kind | Id | Notes |
|---|---|---|
| Platform default | `platform` | Always listed; selectable when platform gateway configured |
| Owned mailbox | `account:<UserEmailAccount.id>` | Must belong to caller + tenant, provider entitled, status `CONNECTED`/`SYNCING` |
| Shared mailbox | `shared:<SharedMailboxConfig.id>` | Definition must exist, `enabled !== false`, account exists in tenant, provider entitled, caller in `authorizedUserIds` or roles in `authorizedRoles` |

Stored configs (`mail.tenant_settings.defaultSender`, `mail.module_routing[module]`, `mail.user_preferences.*`, `mail.shared_mailboxes`) use `SenderRef`:
`{ kind: "platform" } | { kind: "account", accountId } | { kind: "shared", mailboxId }`.

## 3. Module routing (configurable; no mandatory mailboxes)

Tenant admins configure per-module defaults at `PUT /api/mail/module-routing` (UI: Tenant → Mail Settings → Module Routing). Recognized module keys (`MAIL_MODULES`):

| Module key | Typical mailbox routing | Example |
|---|---|---|
| `finance` | Accounts mailbox | Shared "Accounts" or tenant default |
| `crm` | Sales mailbox | Shared "Sales" |
| `recruitment` | Careers mailbox | Shared "Careers" |
| `hr` | HR mailbox | Shared "HR" |
| `projects` | Project comms mailbox | Shared "Projects" |
| `helpdesk` | Support mailbox | Shared "Support" |
| `procurement` | Procurement mailbox | Shared "Procurement" |
| `training` | Training mailbox | Default |
| `performance` | HR mailbox | Default |
| `calendar` | General/HR mailbox | Default |
| `payroll` | Payroll mailbox | Default (confidential) |
| `attendance` | HR mailbox | Default |
| `general` | General notifications | Default Mail |

Unconfigured modules → tenant general default → platform default. Tenants are **not** required to create any of these mailboxes; Default Mail covers any unconfigured module.

## 4. Source module keys used by integrated flows

| Integrated flow | `sourceModule` | `sourceResourceId` |
|---|---|---|
| CRM proposal/quotation send (`dispatchProposalEmail`) | `crm` | proposal id |
| HR workflow emails — payroll events (`payrollRunStatusUpdate`) | `payroll` | `eventKey` |
| HR workflow emails — recruitment events (candidate/interview/offer/jobApplied) | `recruitment` | `eventKey` |
| HR workflow emails — all other HR events | `hr` | `eventKey` |
| Generic `/api/email/send` | body `sourceModule` (default `general`) | body `sourceResourceId` |
| Webmail composer (non-account sender) | `general` | — |

## 5. Fallback & warning examples

| Scenario | Result |
|---|---|
| User pref points to an account that lost add-on entitlement | Falls back to next hierarchy level; `fallbackApplied: true`; warning mentions unavailable sender; actual sender recorded |
| Explicit sender is caller's account in `REAUTH_REQUIRED` | Falls back; warning "Selected sender ... is unavailable (Connection expired — reconnect this mailbox). Using the next authorized sender." |
| Explicit sender id belongs to another user / forged | `403 MAIL_SENDER_NOT_AUTHORIZED` |
| Explicit sender is a non-entitled provider account | `403 MAIL_ADDON_REQUIRED` with `requiredAddon` |
| No tenant/admin configuration, no add-on | Platform default used (`source: platform_default`) — normal base-case business mail works |
| Platform gateway not configured and no selectable sender | `503 MAIL_GATEWAY_NOT_CONFIGURED` |

## 6. Security rules

- Frontend ids validated server-side against `listAvailableSenders` for the caller; never trusted.
- Tenant policy / explicit security restrictions (`deniedPermissions`, admin-only config, entitlement) always override user preference.
- Explicit selection never silently impersonates another sender; fallback always records the actual sender and warning in the delivery log.
- Shared mailbox access requires explicit user id or role match (no implicit admin access; super admin bypass only for platform operators).
