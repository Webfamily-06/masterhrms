# MASTERHRMS — Mail Add-on Entitlement Matrix

**Date:** 2026-12-17

## 1. Entitlement model

Three independent states are always evaluated:

| State | Where evaluated | Meaning |
|---|---|---|
| **Add-on purchased/active** | `checkTenantEntitlement` (middleware/entitlements.ts) → `TenantAddon.status` active/trial (+ `trialEndsAt`), `superAdminOverride`, platform `Addon.status` | Unlocks the capability class |
| **Provider connected** | `UserEmailAccount.status` (`CONNECTED`/`SYNCING` = sendable; `AUTH_EXPIRED`, `REAUTH_REQUIRED`, `DISCONNECTED`, `SYNC_FAILED`, `CONNECTION_FAILED`, `NOT_CONFIGURED` = not sendable) | The mailbox credentials are healthy |
| **User authorized** | `UserEmailAccount.userId === caller` OR shared mailbox config `authorizedUserIds` / `authorizedRoles` match | The caller may use the mailbox |

A send succeeds only when all applicable states pass.

## 2. Matrix — without any mail add-on

| Capability | Entitled? | Behaviour |
|---|---|---|
| MasterHRMS Default Mail send (business) | ✅ Yes | Platform sender used; tenant display name/Reply-To/signature applied |
| Basic business email sending from modules | ✅ Yes | Via `MailDeliveryService` → platform default |
| Platform transactional email (auth/OTP/reset/verification) | ✅ Yes | Existing platform transactional infrastructure |
| Connect Gmail / Outlook / Zoho / SMTP / IMAP / POP3 / Yahoo | ❌ No | `403 ADDON_NOT_ENTITLED` (`requiredAddon: email-box` or provider add-on); UI shows "Add-on Required" |
| Send from connected mailbox | ❌ No | `checkAccountMailboxEntitlement` → `MAIL_ADDON_REQUIRED` |
| Shared mailbox creation | ❌ No | Validated against provider entitlement |
| View tenant mail settings | ✅ Yes (admin) | UI available; sender choices limited to platform + entitled accounts |
| View delivery logs / retry | ✅ Yes (admin) | Logs available; retry re-checks entitlement |

## 3. Matrix — after purchasing

| Add-on slug | Price config | Unlocks |
|---|---|---|
| `email-box` | `COMMERCE_PRICE_EMAIL_BOX_MONTHLY` (default 49) | **All** external mailbox providers: Gmail, Outlook/Microsoft, Zoho, Yahoo, SMTP, IMAP, POP3, manual/private hosts, GoDaddy/Hostinger/Titan/Yahoo-manual |
| `outlook-mail` | `COMMERCE_PRICE_OUTLOOK_MAIL_MONTHLY` (default 49) | Microsoft 365 / Outlook.com (`provider: microsoft`) |
| `zoho-mail` | `COMMERCE_PRICE_ZOHO_MAIL_MONTHLY` (default 49) | Zoho Mail (`provider: zoho`) |
| `icloud-mail` | `COMMERCE_PRICE_ICLOUD_MAIL_MONTHLY` (default 49) | iCloud Mail (`provider: icloud`) — also requires iCloud publication (`coming_soon` → published) |

## 4. Enforcement points (code)

| Location | What changed |
|---|---|
| `server/src/services/email/mail-entitlement.service.ts` | Single source of truth: `getTenantMailAddonState`, `checkMailboxProviderEntitlement`, `checkAccountMailboxEntitlement`, `requiredAddonForProvider` |
| `server/src/services/email/mail-sender-routing.service.ts` | Only marks external senders `selectable` when entitled; re-checks in `sendMail` dispatch |
| `server/src/routes/mail.routes.ts` | Tenant settings sender refs, module routing, shared mailboxes validated against entitlement |
| `server/src/routes/user-email-accounts.routes.ts` | OAuth authorize, account create/update, `assertAccountAddonEntitled` (used by send/sync/test etc.), manual-listed provider conflict, `detectListedMailProvider` (gmail → `email-box`) |
| `server/src/routes/user-email-features.routes.ts` | `resolveOwnedEntitledAccount` now uses `checkAccountMailboxEntitlement` |
| `CMS/src/lib/email-provider-presets.ts` | All external providers marked `tier: "pro"` with `addonSlug` (`email-box` for Gmail/IMAP/POP3/GoDaddy/Hostinger/Titan/Yahoo; provider add-ons remain for Outlook/Zoho/iCloud) |
| `CMS/src/components/email/email-quick-connect.tsx` | Copy updated: external connections need a mail add-on; Default Mail always included |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` | Default Mail inclusion banner |

## 5. Independent states shown in UI

- **Addon not purchased** → provider row shows "Pro Add-on" lock badge + purchase CTA (admins) or contact-admin message.
- **Addon purchased but provider not connected** → provider appears in quick-connect as unlocked; sender dropdown has no entry until a connection exists.
- **Provider connected** → appears in `/api/mail/senders` with status (`connected`, `auth_expired`, `reauth_required`, `disconnected`, ...).
- **Connection expired / revoked** → listed but not selectable with reconnect notice; explicit selection triggers approved fallback with warning (if owned) or error.
- **Connection disabled** → `DISCONNECTED` status → not selectable.

## 6. Backward-compatibility notes

- This intentionally changes the previous free tier: Gmail, IMAP, POP3, SMTP and Yahoo connections were previously free; they now require `email-box` (or the appropriate provider add-on for Outlook/Zoho/iCloud).
- Existing connected accounts without an active add-on remain in the database and remain visible in settings, but sending/using them returns `MAIL_ADDON_REQUIRED` until an add-on is activated.
- Platform default mail and existing transactional auth emails continue to work without any add-on.
- No production data or entitlement rows were modified.
