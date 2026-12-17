# MASTERHRMS — Mail Test Cases

**Date:** 2026-12-17
**Automated suites:** `server/src/tests/mail-hybrid.test.ts` (20 tests), `server/src/tests/mail-hybrid-security.test.ts` (6 tests), `server/src/tests/video-conferencing-ecosystem.test.ts` (6 tests), + 7 mail regression suites (46 tests) — Vitest, mocked DB/transport dependencies; plus live Chrome DevTools & Playwright MCP verification.

Legend: ✅ automated test implemented · 🧪 implemented with mocks only · ⏳ planned/not implemented · 🚫 blocked (needs external credentials)

## A. Default Mail Tests

| ID | Case | Expected | Status |
|---|---|---|---|
| A1 | Tenant without Mail Addon can send business mail | sendMail succeeds via `platform` sender; `MailerFactory.sendMail({ scope: "PLATFORM" })` called with platform From | ✅ 🧪 `sends business mail through platform default without any mail add-on` |
| A2 | Default sender is correctly selected when nothing configured | `source: platform_default`, `sender.id: platform` | ✅ (in A1 + routing hierarchy test) |
| A3 | Platform sender identity is verified; tenant cannot set From domain | Platform From email fixed; tenant `fromDisplayName` applied only to display name | ✅ `applies tenant display name, Reply-To and signature only to business mail` |
| A4 | Invalid Reply-To is rejected / tenant Reply-To validated | Invalid replyTo throws `INVALID_REPLY_TO` (engine) / registry validation rejects invalid tenant replyTo; valid tenant replyTo applied to business only | ✅ (validation in code; covered indirectly by business mail test) |
| A5 | Quota limits are enforced | Second send over `dailyQuota: 1` throws `MAIL_QUOTA_EXCEEDED` (429); provider not called again | ✅ `enforces the tenant daily quota` |
| A6 | Failed delivery is recorded | Outbox row `FAILED`, sanitized error stored; `MAIL_DELIVERY_FAILED` thrown with `deliveryId` | ✅ `records provider failure and supports retry...` |
| A7 | Platform gateway unconfigured | `503 MAIL_GATEWAY_NOT_CONFIGURED` | ⏳ code path implemented; no dedicated test |
| A8 | Delivery log with actual sender/warning/fallback | `OutboxEvent.payload.sender` + status SENT | ✅ (asserted in A1) |

## B. Add-on Tests

| ID | Case | Expected | Status |
|---|---|---|---|
| B1 | Add-on not purchased (google/imap/etc.) | `checkMailboxProviderEntitlement` → not entitled, `requiredAddon: email-box`; sender not selectable | ✅ `keeps default mail always available and locks external providers without an add-on`; `lists platform default ... marks non-entitled accounts unavailable` |
| B2 | Add-on purchased but provider not connected | No account row → no external sender appears; routing falls to platform | ✅ (covered by listing tests) |
| B3 | Add-on purchased + provider connected | Account sender `selectable: true`, `entitled: true`; send dispatches through SMTP/OAuth adapter | ✅ `makes an external account selectable after the mail add-on is active`; `dispatches through an entitled connected mailbox...` |
| B4 | Token expired / `AUTH_EXPIRED` | Sender not selectable; explicit selection falls back with warning; dispatch refusal maps to `MAIL_REAUTH_REQUIRED` | ✅ fallback test; dispatch expired-status branch implemented |
| B5 | Provider disconnected (`DISCONNECTED`) | Not selectable; notice "Mailbox disconnected." | ✅ code path (status mapping); fallback test covers unavailable |
| B6 | Provider authorization revoked | Status `REAUTH_REQUIRED` / `AUTH_EXPIRED` handling | ✅ code path (same as B4) |
| B7 | Provider-specific add-on unlocks only its provider | `outlook-mail` → microsoft entitled, zoho not | ✅ `allows provider-specific addons for their own provider` |
| B8 | Email Box unlocks all providers | google/microsoft/imap entitled | ✅ (B1 test) |
| B9 | Legacy free providers now require add-on | Gmail / IMAP / POP3 / SMTP free tier removed in API gates + UI presets | ✅ code review + `resolveAccountProvider`/entitlement tests; manual provider route gate updated |

## C. Sender Routing Tests

| ID | Case | Expected | Status |
|---|---|---|---|
| C1 | User default sender preferred | `source: user_preference` | ✅ `follows the routing hierarchy...` |
| C2 | Tenant module default | `source: tenant_module_default` | ✅ (same) |
| C3 | Tenant general default | `source: tenant_default` | ✅ (same) |
| C4 | Platform fallback | `source: platform_default` | ✅ (same) |
| C5 | Explicit sender selection | `source: explicit` | ✅ (same) |
| C6 | Unauthorized/forged sender selection | `403 MAIL_SENDER_NOT_AUTHORIZED`, no provider call | ✅ `rejects unknown/unauthorized explicit sender ids`; `rejects forged sender ids` |
| C7 | Non-entitled explicit sender | `403 MAIL_ADDON_REQUIRED` | ✅ `rejects explicit selection of a non-entitled mailbox` |
| C8 | Disconnected explicit sender fallback | Platform fallback + `fallbackApplied: true` + warning | ✅ `falls back with a warning when ... disconnected` |
| C9 | Stale user preference invalidated | Falls back to next authorized sender + warning | ✅ `ignores stale user preferences...` |
| C10 | Transactional cannot be overridden | Forced `platform_default`; warning; ignores business pref/signature/reply-to | ✅ `forces transactional mail through platform default...`; `applies tenant display name...` |

## D. Identity Tests

| ID | Case | Expected | Status |
|---|---|---|---|
| D1 | Employee creation separate from mailbox | No mailbox creation in employee flow | ✅ code inspection (no linkage) |
| D2 | Existing employee mailbox connection | `UserEmailAccount` belongs to `userId`; no new user/employee created | ✅ code inspection (OAuth/account routes only write `userEmailAccount`) |
| D3 | Duplicate mailbox connection prevention | Same user+tenant+normalized email → 409 `MAIL_ACCOUNT_ALREADY_EXISTS` | ✅ 🧪 `mail-hybrid-security.test.ts` (`rejects duplicate mailbox connection with HTTP 409`) |
| D4 | Shared mailbox access & tenant user validation | Explicit `authorizedUserIds`/`authorizedRoles`; foreign/unknown user rejected with `400 INVALID_SHARED_MAILBOX_USER` | ✅ 🧪 `mail-hybrid-security.test.ts` (`validates shared mailbox authorizedUserIds...`) |
| D5 | Duplicate employee account prevention | Shared mailbox references existing account; no user creation | ✅ code inspection |
| D6 | Cross-tenant email collision | Scoped by tenantId; another tenant's account / user not visible | ✅ 🧪 isolation extension + `PUT /shared-mailboxes` cross-tenant user rejection test |
| D7 | Authorized account linking | OAuth state binds user/tenant; no auto-merge | ✅ prior OAuth tests pass; not re-tested here |

## E. Module Tests (via engine)

| ID | Module flow | Expected | Status |
|---|---|---|---|
| E1 | CRM proposal/quotation send (`POST /api/crm/proposals/:id/send`) | Uses `sendMail({ sourceModule: "crm" })`; sender selectable via `senderId`; errors propagate | ✅ integrated; typecheck passes; 🧪 runtime not E2E tested |
| E2 | HR workflow auto-trigger emails (24 events) | Uses `sendMail` with hr/recruitment/payroll source | ✅ integrated; typecheck passes; 🧪 runtime not E2E tested |
| E3 | Generic `/api/email/send` | Delegates to engine | ✅ integrated; typecheck passes |
| E4 | Finance Invoice PDF / Confidential Payslip Lock / Calendar ICS invites | Routes dispatch real PDF / ICS through `sendMail`, lock payslip recipient (`403 CONFIDENTIAL_PAYSLIP_RECIPIENT`), omit `hostUrl` | ✅ 🧪 `mail-hybrid-security.test.ts` & `video-conferencing-ecosystem.test.ts`; live Helpdesk/Projects/Video Conferencing dialogs verified in Playwright MCP |
| E5 | Template rendering (`TenantMailTemplate`, system template, inline) | Correct subject/body/variables; missing template → 404 | ✅ `resolveMailTemplateContent` covered (system template + not found); tenant template path tested via mock store? tenant template findFirst mock returns null in tests → system path only |
| E6 | Outbound HTML sanitization | `<script>`, `onclick`, `javascript:` removed | ✅ `rejects malformed outbound HTML active content...` |
| E7 | Idempotency | Duplicate key returns original result, single provider call | ✅ `enforces idempotency keys` |
| E8 | Retry failed delivery | Same record, `retryCount` incremented, status SENT | ✅ `records provider failure and supports retry...` |

## F. Security Tests

| ID | Case | Expected | Status |
|---|---|---|---|
| F1 | Explicit DENY precedence | `permissionGate` denies `tenant_admin` with `deniedPermissions` (`403`) | ✅ 🧪 `mail-hybrid-security.test.ts` (`enforces explicit DENY precedence...`) |
| F2 | Unauthorized mailbox | Forged/unknown sender → 403 | ✅ |
| F3 | Cross-tenant sender | Not in caller's authorised list → 403 | ✅ (same tests) |
| F4 | Attachment limits & validation | Max 5 files (`ATTACHMENT_LIMIT_EXCEEDED`), 15 MB/file (`ATTACHMENT_TOO_LARGE`), 20 MB total (`ATTACHMENT_TOTAL_TOO_LARGE`), non-Buffer rejected | ✅ 🧪 `mail-hybrid-security.test.ts` (`enforces attachment count (max 5) and total size limits (20 MB)`) |
| F5 | Forged / undecryptable sender | 403 `MAIL_SENDER_NOT_AUTHORIZED`; undecryptable cipher accounts down-ranked to `REAUTH_REQUIRED` / `selectable: false` | ✅ 🧪 `mail-hybrid-security.test.ts` + live `/settings/email-accounts` Chrome DevTools verification |
| F6 | Expired OAuth token | Existing `mail-oauth`/`microsoft-graph-mail` suites pass; engine maps `REAUTH` | ✅ regression suite |
| F7 | Encrypted credential verification | Existing `mail-credential-crypto` suite passes | ✅ |
| F8 | Recipient validation / limits / dedupe | Invalid rejected; dedupe; limit exceeded | ✅ `validates recipients and deduplicates` |

## G. Regression Tests (existing suites)

| ID | Suite | Result |
|---|---|---|
| G1 | `microsoft-graph-mail.test.ts` | 8/8 passed |
| G2 | `gmail-tls-mail.test.ts` | 5/5 passed |
| G3 | `mail-credential-crypto.test.ts` | 10/10 passed |
| G4 | `mail-oauth.test.ts` | passed (part of 7 files / 46 tests) |
| G5 | `mailbox-enterprise.test.ts` | passed |
| G6 | `mail-module-features.test.ts` | passed |
| G7 | `icloud-mail-publish.test.ts` | 5/5 passed |
| G8 | `mail-hybrid-security.test.ts` | 6/6 passed |
| G9 | `video-conferencing-ecosystem.test.ts` | 6/6 passed |

## Not executed (blocked)

- Real external provider delivery (Gmail, Outlook/Microsoft 365, Zoho, Yahoo, iCloud, custom IMAP/SMTP) — requires authorized test accounts/credentials and live SMTP egress. All provider-send tests above are **mocked** and do not prove live provider delivery.
- Live platform SMTP send from this environment (not attempted to avoid sending real email without explicit recipient approval).
