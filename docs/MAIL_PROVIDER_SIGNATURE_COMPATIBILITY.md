# MasterHRMS Mail Provider Signature Compatibility & Protocol Matrix

**Purpose:** Document accurate, code-verified capabilities and limitations for discovering, importing, and applying email signatures across all supported MasterHRMS Mail providers.

---

## 1. Provider API Compatibility Matrix

| Provider | Protocol / API Used | Auto-Discover Webmail Signatures | Required OAuth Scope | Outbound Send Signature Behavior | Implemented Status |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **Google Gmail / Google Workspace** | Gmail REST API (`GET https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs`) | **Supported** | `https://www.googleapis.com/auth/gmail.settings.basic` + `https://mail.google.com/` | SMTP XOAUTH2 does **not** automatically append Gmail's webmail signature; MasterHRMS Mail Compose applies your active signature locally to prevent duplicates. Existing Gmail accounts connected prior to adding `gmail.settings.basic` must click **Reconnect** once. | Implemented in `MailOAuthService.fetchProviderSignatures` & tested via mock unit test |
| **Zoho Mail** | Zoho Mail REST API (`GET ${mailApiBase}/api/accounts/signature`) | **Supported** | `ZohoMail.accounts.READ` (already requested) | Zoho REST `/api/accounts/{id}/messages` sends HTML payload directly from Compose; imported signatures can be set as Default New / Reply in MasterHRMS Mail. | Implemented in `MailOAuthService.fetchProviderSignatures` & tested via mock unit test |
| **Microsoft 365 / Outlook / Exchange Online** | Microsoft Graph API (`v1.0/users/me/mailboxSettings`) | **Unsupported by Graph v1.0** | `Mail.ReadWrite`, `Mail.Send`, `User.Read` | Microsoft Graph `mailboxSettings` exposes automatic replies (`OOO`), `timeZone`, `language`, and `workingHours`, but **does not expose Outlook HTML email signatures** (`outlook.com` / OWA / Roaming Signatures have no stable documented REST endpoint in Graph v1.0). MasterHRMS honestly shows `MICROSOFT • Manual Fallback Required` and guides users to create/paste their HTML signature in MasterHRMS Mail. | Implemented & live-verified in Chrome DevTools (`200 OK`) |
| **Yahoo Mail** | IMAP + SMTP XOAUTH2 | **Unsupported by Protocol** | `mail-r`, `mail-w` | No standard IMAP/SMTP protocol mechanism reads Yahoo webmail signatures. Handled via MasterHRMS Mail signatures. | Implemented (`supported: false`) |
| **Custom IMAP / POP3 / SMTP** (including GoDaddy, Hostinger, Titan, iCloud app passwords) | RFC IMAP / POP3 + SMTP | **Unsupported by Protocol** | App password / TLS credentials | Standard IMAP, POP3, and SMTP protocols transfer messages only and carry no account signature API. Managed natively inside MasterHRMS Mail Signatures. | Implemented (`supported: false`) |

---

## 2. Duplicate Signature Prevention Strategy

1. **Provider Import Deduplication (`POST /api/user/email-accounts/:id/signatures/import-provider`):**
   Compares imported signature label (`${name} (${PROVIDER})`) and trimmed `htmlBody` against existing `UserEmailSignature` rows for `(accountId, tenantId, userId)`. Matching signatures update in place instead of creating duplicate entries.
2. **Compose Editor Insertion & Stripping (`CMS/src/components/email/mail-compose-modal.tsx`):**
   - Signatures are wrapped in `<!-- masterhrms-signature-start --><div data-mail-signature="true">...</div><!-- masterhrms-signature-end -->`.
   - Replaced previous fragile `[\s\S]*?<\/div>` regex with DOM-aware `stripSignatureBlocks()` (`DOMParser` query removing all `[data-mail-signature="true"]` nodes + sentinel comment fallback) so signatures containing nested `<div>` elements never leave orphan markup.
   - Before auto-inserting the default New or Reply signature, `normalizeSigText()` compares normalized plain text against the draft/reply HTML body so a signature that already exists in a thread/reply is not inserted twice.
   - Compose Signature menu includes **"No Signature (Remove)"** to strip signatures cleanly in one click.
