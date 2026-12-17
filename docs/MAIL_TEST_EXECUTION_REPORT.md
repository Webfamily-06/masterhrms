# MASTERHRMS — Mail Test Execution Report

**Date:** 2026-12-17
**Environment:** local Windows workspace, Vitest 2.1.9
**Commands executed:**

```bash
# Integrated Hybrid Mail, Security, Conferencing & Regression Suites
cd server && npx vitest run \
  src/tests/mail-hybrid.test.ts \
  src/tests/mail-hybrid-security.test.ts \
  src/tests/video-conferencing-ecosystem.test.ts \
  src/tests/mail-credential-crypto.test.ts \
  src/tests/mail-module-features.test.ts \
  src/tests/mail-oauth.test.ts \
  src/tests/mailbox-enterprise.test.ts \
  src/tests/microsoft-graph-mail.test.ts \
  src/tests/gmail-tls-mail.test.ts \
  src/tests/icloud-mail-publish.test.ts --reporter=verbose
# → Test Files 10 passed (10) | Tests 78 passed (78) | Duration 6.97s

# Typechecks
cd server && npx tsc --noEmit   # exit 0 (SERVER_TSC_OK)
cd CMS && npx tsc --noEmit      # exit 0 (CMS_TSC_OK)
```

## Suite Breakdown (78/78 passed, mocked DB/transport)

| Test File | Passed | Scope |
|---|---|---|
| `mail-hybrid.test.ts` | 20/20 | Entitlements, sender routing hierarchy, `sendMail` engine, quota, idempotency, retry, HTML sanitization |
| `mail-hybrid-security.test.ts` | 6/6 | Explicit DENY precedence (`403`), duplicate mailbox (`409`), shared mailbox tenant user validation (`400`), attachment count/size limits, undecryptable cipher `REAUTH_REQUIRED` fallback, Finance Invoice PDF + Payroll confidential payslip + Calendar ICS routing |
| `video-conferencing-ecosystem.test.ts` | 6/6 | Video conferencing providers, RBAC/DENY, external ICS invites (`hostUrl` omitted) |
| `mail-credential-crypto.test.ts` | 10/10 | AES-256-GCM keyring, rotation, Zoho India DC account discovery |
| `mail-module-features.test.ts` | 9/9 | Search operators, classification, ICS invites, rules, signatures, project role visibility |
| `microsoft-graph-mail.test.ts` | 8/8 | Microsoft Graph OAuth lifecycle, single-flight refresh, `#EXT#` handling, delta pagination |
| `mailbox-enterprise.test.ts` | 6/6 | Deliverability/DMARC alignment, RFC2047 decoding, IMAP literal/folder normalization |
| `gmail-tls-mail.test.ts` | 5/5 | Gmail OAuth, SNI TLS verification, self-signed certificate rejection |
| `icloud-mail-publish.test.ts` | 5/5 | iCloud Mail pre-booking, encrypted test config, IMAP/SMTP probe, live publish |
| `mail-oauth.test.ts` | 3/3 | Outlook OAuth callback recursion guard & `PaydeskPayrollService` AppRole guard |

## Live Localhost Browser Verification (Chrome DevTools MCP & Playwright MCP)

| Check | Tool / Session | Observed Result |
|---|---|---|
| `/settings/email-accounts` | Chrome DevTools MCP (`employee@masterhrms.com`) | **0** console errors; form/label issues reduced from 2+14 to **0**; live `/api/mail/senders?module=general` returns `selectable: false` & `status: "reauth_required"` for undecryptable accounts and `selectable: true` for `MasterHRMS Default Mail` (`support@webfamily.in`) |
| `/email` empty mailbox compose | Playwright MCP (`Sarah HR Lead`) | **0** console errors; renders `"MasterHRMS Default Mail is ready"`, `"Compose via Default Mail"` opens `<MailComposeModal accountId="" />` populated with `MasterHRMS Default Mail` |
| `/me/helpdesk` email dialog | Playwright MCP (`Sarah HR Lead`) | **0** console errors; `Email Requester` opens `<ModuleEmailSendDialog module="helpdesk" />` (`GET /api/mail/senders?module=helpdesk` `200 OK`) |
| `/me/projects` & Video Meetings | Playwright MCP (`Sarah HR Lead`) | **0** console errors; `Email Update` opens `<ModuleEmailSendDialog module="projects" />` (`200 OK`); adding an external guest in Video Meetings dynamically mounts `Send Guest Invites From` (`<MailSenderSelect module="calendar" />`) |
| `/me/calendar` dialog | Playwright MCP (`Sarah HR Lead`) | **0** console errors |
| Role/access guards | DevTools MCP & Playwright MCP | Non-admin sessions fail closed cleanly: `/tenant/mail-settings` redirects; `/tenant/addon` displays `HTTP 403 Access Denied`; `/api/invoices` & `/api/crm/leads` return `403` |
| Pre-existing unrelated error noted | Playwright MCP (`/me/zoom-meetings`) | Legacy `GET /api/hr/zoom-meetings` returned `500` (existing non-hybrid-mail endpoint; `/api/video-conferencing/*` returned `200`) |

## mail-hybrid.test.ts — 20 tests passed

| Group | Tests | Result |
|---|---|---|
| Hybrid Mail entitlements (5) | default mail always available / external locked; provider-specific add-ons; provider inference + account entitlement | ✅ 5/5 |
| Mail sender listing and routing (8) | platform always selectable; add-on unlocks account; full hierarchy explicit > user pref > module default > tenant default > platform; forged id 403; non-entitled 403; disconnected fallback with warning; stale preference fallback; transactional forced platform | ✅ 8/8 |
| Central Mail Delivery Engine (7) | platform default send with no add-on; tenant display name/Reply-To/signature business-only; entitled account dispatch via SMTP adapter; forged sender rejected; recipient validation/dedupe; idempotency; quota; failure recording + retry; HTML sanitization + template resolution | ✅ 7/7 |

(Some engine cases share a `it(...)` block; total 20 `it` cases.)

## Bugs caught by tests during development

1. `resolveSenderForSend` passed `senderRefToId(undefined)` (which defaults to `"platform"`) into `trySenderId` for unset module routing — causing `source` to be reported as `tenant_module_default` / `tenant_default` instead of falling through. Fixed with explicit reference guards.
2. Transactional reply-to expectation confirmed correct behavior: transactional mail uses platform policy Reply-To (`support@platform.test`), never tenant business Reply-To.

## Not executed / blocked

| Test category | Reason | Classification |
|---|---|---|
| Live Gmail / Outlook / Zoho / Yahoo / iCloud OAuth send & sync | No authorized test accounts/credentials provided; spec prohibits fake delivery simulation and production changes | **BLOCKED** |
| Live platform SMTP/Resend delivery | No test recipient authorized; env SMTP config present but sending real email was not requested | **BLOCKED / pending authorization** |
| Interactive Workspace Owner / Super Admin click-through of `/tenant/addon` & `/tenant/mail-settings` | Admin credentials not used interactively in browser; admin API contracts verified via `mail-hybrid.test.ts`, `mail-hybrid-security.test.ts`, and `CMS` typecheck | **PARTIAL (non-admin guards verified live; admin UI typechecked & API-tested)** |
| Full non-mail repository Vitest suite | Only the 10 mail + video conferencing suites were run in this verification cycle | **NOT RUN** |

## Honest classification

- **Verified with mocks (Vitest):** 10/10 files, 78/78 tests passed (`mail-hybrid`, `mail-hybrid-security`, `video-conferencing-ecosystem`, plus 7 prior mail suites). Mocks do not prove live external provider delivery.
- **Verified statically:** TypeScript compilation in both `server/` (`npx tsc --noEmit`) and `CMS/` (`npx tsc --noEmit`) exits 0.
- **Verified live on localhost (`:3000` & `:4000`):** Chrome DevTools MCP + Playwright MCP confirmed live `/settings/email-accounts`, `/email` empty Default Mail compose, `/me/helpdesk`, `/me/projects`, `/me/calendar`, `/api/mail/senders`, and fail-closed non-admin role guards.
- **Not verified:** live OAuth/SMTP provider delivery, production database writes, interactive Tenant Owner/Super Admin browser login.
