# MASTERHRMS — Mail Provider Capability Matrix

**Date:** 2026-12-17

| Provider key | Provider | Outbound send | Inbound sync | OAuth | Required add-on (if no `email-box`) | Code path | Verification status |
|---|---|---|---|---|---|---|---|
| `platform` | MasterHRMS Default Mail (SMTP or Resend) | Yes (SMTP / Resend) | No | No | None — always available | `MailerFactory.sendMail({ scope: "PLATFORM" })` | Code + mocked unit tests. Live SMTP depends on platform env/settings. |
| `google` / gmail | Gmail / Google Workspace | Yes (Gmail API/XOAUTH2 via `sendOAuthMail` or SMTP) | Yes (IMAP / REST sync) | Google OAuth 2.0 | `email-box` | `mail-oauth.service.ts` + `user-mail-client.service.ts` | Existing code; prior unit/regression tests pass; live credentials not verified |
| `microsoft` / outlook | Microsoft 365 / Outlook.com | Yes (Graph `Mail.Send`) | Yes (Graph delta sync) | Microsoft OAuth 2.0 | `outlook-mail` (or `email-box`) | `microsoft-graph-mail.adapter.ts` + `mail-oauth.service.ts` | Existing code; Graph unit suite (8/8) passes; live credentials not verified |
| `zoho` | Zoho Mail (multi-region: com/in/eu/com.au) | Yes (Zoho REST / SMTP) | Yes (Zoho REST / IMAP) | Zoho OAuth 2.0 | `zoho-mail` (or `email-box`) | `mail-oauth.service.ts` | Existing code; live credentials not verified |
| `yahoo` | Yahoo Mail | Yes (SMTP XOAUTH2) | Yes (IMAP) | Yahoo OAuth 2.0 | `email-box` | `mail-oauth.service.ts` + `user-mail-client.service.ts` | Existing code; live credentials not verified |
| `imap` | Custom IMAP + SMTP (cPanel/private, GoDaddy, Hostinger, Titan) | Yes (SMTP) | Yes (IMAP) | No | `email-box` | `user-mail-client.service.ts` | Existing code; unit tests pass; live credentials not verified |
| `pop3` | POP3 + SMTP | Yes (SMTP) | Yes (POP3) | No | `email-box` | `user-mail-client.service.ts` | Existing code; live credentials not verified |
| `icloud` | Apple iCloud Mail | Yes (SMTP) | Yes (IMAP) | App-specific password (no OAuth) | `icloud-mail` (or `email-box`) | `icloud-mail-config.service.ts` + `user-mail-client.service.ts` | Add-on status `coming_soon` (pre-booking); gated by publish config |
| `resend` | Resend HTTPS API | Yes (platform driver when `email.provider_type = resend`) | No | No | None — platform driver | `MailerFactory.sendMail` | Existing code; live API not verified |

## Capability notes

- **IMAP / POP3** are inbound protocols only; outbound always uses SMTP (or OAuth API where supported).
- **POP3** support is preserved from the existing implementation (no UIDL persistent dedup map — pre-existing limitation noted in prior audit).
- **Sending from a connected account** always uses the exact existing adapter path: `MailOAuthService.sendOAuthMail` for OAuth accounts (`microsoft`, `google`, `zoho`, `yahoo`) or `UserMailClientService.sendSmtp` for password-based accounts.
- **Allowlist:** `MAIL_ADDON_SLUGS = ["email-box", "outlook-mail", "zoho-mail", "icloud-mail"]`.
- **Default mail** is not a "provider connection": it requires no add-on, no provider OAuth, and no user mailbox authorization.

## Provider entitlement resolution

`checkMailboxProviderEntitlement(tenantId, provider, isSuperAdmin)`:
1. Super admin → entitled (`super_admin_bypass`).
2. `email-box` active → entitled for every provider (`unlockedBy: "email-box"`).
3. Provider-specific add-on active (`outlook-mail` / `zoho-mail` / `icloud-mail`) → entitled for that provider.
4. Else → not entitled, `requiredAddon = email-box` for google/yahoo/imap/pop3/smtp; `outlook-mail`/`zoho-mail`/`icloud-mail` for the matching provider.
