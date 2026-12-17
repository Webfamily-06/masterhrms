# MASTERHRMS — Mail Security Audit

**Date:** 2026-12-17
**Scope:** Hybrid mail implementation + existing mail module controls relevant to the spec's Phase 14 checklist.

| # | Control | Status | Implementation / Evidence |
|---|---|---|---|
| 1 | Tenant-level mailbox isolation | ✅ Existing + verified | All mail routes: `requireAuth` → `resolveTenantContext`; Prisma dynamic proxy + tenant isolation extension; explicit `tenantId` filters in queries; `OutboxEvent` rows tenant-scoped; shared mailbox accounts must exist in same tenant |
| 2 | User-level mailbox authorization | ✅ Existing + verified | `UserEmailAccount` queries filter `{ id, userId, tenantId }`; sender resolution checks `userId` ownership; shared mailbox explicit user/role lists; super admin bypass only for platform ops |
| 3 | Explicit DENY precedence | ✅ Verified (route tests) | `mail.routes.ts` permissionGate checks `deniedPermissions` first (returns false before grants/roles); `email.routes.ts` checks denied first; HTTP route tests in `mail-hybrid-security.test.ts` confirm `tenant_admin` with denied `email.send` / `email.manage` gets `403` |
| 4 | OAuth state validation | ✅ Existing — verified via regression tests only | `mail-oauth.service.ts`/OAuth tests (`mail-oauth.test.ts`) — state bound to user/tenant; not re-audited line-by-line this phase |
| 5 | OAuth scope validation | ✅ Existing — verified via tests | Microsoft Graph asserts `Mail.Send`/`Mail.Read` scopes; Gmail OAuth scopes; `grantedScopes` persisted; `microsoft-graph-mail.test.ts` passes |
| 6 | Token refresh handling | ✅ Existing — verified via tests | Single-flight refresh in `mail-oauth.service.ts` / Graph adapter; tests (Graph 8/8, Gmail TLS 5/5, mail-credential-crypto 10/10) pass |
| 7 | Encrypted token persistence & cipher health | ✅ Verified | AES-256-GCM via `user-email-crypto.service.ts`; `inspectAccountCredentialHealth` catches key mismatch on stored ciphers and down-ranks accounts to `REAUTH_REQUIRED` / `selectable: false` in both `/api/mail/senders` and `/api/mail/tenant-settings`; verified in `mail-hybrid-security.test.ts` & live DevTools check |
| 8 | Secure SMTP credential storage | ✅ Existing + verified | Same encrypted fields (`incomingPassCipher/Iv/AuthTag`, `smtpPassCipher/Iv/AuthTag`); API sanitizes credentials from responses (`sanitizeAccount`) |
| 9 | No plaintext secrets in logs | ✅ New + existing | `sanitizeSmtpError` scrubs `password=` patterns; `MailerFactory` sanitizes; engine stores only metadata + bounded body, never credentials; no attachment content stored |
| 10 | Attachment access validation | ✅ Verified (tests) | Engine validates: max 5 files, 15 MB/file, 20 MB total (`ATTACHMENT_LIMIT_EXCEEDED`, `ATTACHMENT_TOO_LARGE`, `ATTACHMENT_TOTAL_TOO_LARGE`), Buffer content required, filename sanitized; tested in `mail-hybrid-security.test.ts` |
| 11 | Sender spoofing prevention | ✅ New | Platform default From fixed to platform identity; tenant only display name/Reply-To/signature; header sanitisers strip CR/LF/quotes/angle brackets; frontend sender IDs re-resolved server-side; forged IDs → 403 |
| 12 | Email header validation | ✅ New | Recipient regex, subject CR/LF strip + 300 char cap, display name sanitized 120 chars, Reply-To validated email, HTML active-content stripping (`<script>`, `<iframe>`, `on*` attributes, `javascript:` URLs) |
| 13 | Rate limiting | ✅ New (in-process) | `mail.routes.ts` in-memory: 60/min/user + 300/min/tenant → 429 `MAIL_RATE_LIMITED`; tenant daily quota 500 default (configurable) → 429 `MAIL_QUOTA_EXCEEDED` |
| 14 | Idempotent sending | ✅ New | `idempotencyKey` → unique `OutboxEvent.eventId` hash; replay returns original successful result |
| 15 | Audit logging | ✅ New + existing | `AuditService.logMutation` for `email.delivery_sent`, `email.delivery_failed`, `mail.tenant_settings_updated`, `mail.module_routing_updated`, `mail.shared_mailboxes_updated`, `mail.user_preferences_updated` |
| 16 | Secure disconnect & token revocation | ✅ Existing — verified via tests | `POST /api/user/email-accounts/:id/disconnect` (existing) revokes/removes; `mail-credential-crypto.test.ts` covers isolation |
| 17 | Cross-tenant mailbox access protection | ✅ Verified | Tenant isolation extension fail-closed; shared mailbox account lookup scoped by `tenantId`; sender resolution never returns other tenant's accounts; unit test `rejects forged/unauthorized explicit sender ids` |

| 18 | Confidential payslip recipient lock | ✅ New + verified | `PaydeskPayrollService.remindPayslip` & `POST /payroll/suite/payslips/:id/remind` / `/send` enforce `403 CONFIDENTIAL_PAYSLIP_RECIPIENT` if overridden recipient differs from the employee's canonical email |
| 19 | Shared mailbox tenant membership validation | ✅ New + verified | `PUT /api/mail/shared-mailboxes` validates every `authorizedUserIds` entry exists in `actor.tenantId` (`Profile`, `UserRoleAssignment`, `Employee`), rejecting foreign/unknown IDs with `400 INVALID_SHARED_MAILBOX_USER` |

## Residual risks / gaps

1. **Rate limiter is process-local** (Map in memory) — multi-instance/serverless deployments need Redis-based shared limiter.
2. **Pre-existing legacy direct senders** (`lib/email.ts` auth/billing/calendar/todo helpers, pre-existing `newsletter.service.ts` stub, `external-gateways.service.ts`) remain on their existing transactional infrastructure outside `sendMail`.
3. **OAuth state/scope code was not re-audited line-by-line** in this phase; relies on existing passing regression tests (`mail-oauth.test.ts`, `microsoft-graph-mail.test.ts`, `gmail-tls-mail.test.ts`).
4. **Live provider token refresh/revocation & real external SMTP dispatch** verification requires authorized external test accounts (`BLOCKED`).
5. **HTML sanitization is defense-in-depth only** (regex-based stripping of active content; rich email HTML rendering remains client-side sandboxed via `EmailHtmlFrame`).
6. **Attachment content is not stored** for delivery retry; retry only works for messages whose body was retained and were sent without attachments.
