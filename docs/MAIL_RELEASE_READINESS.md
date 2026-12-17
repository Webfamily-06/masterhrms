# MASTERHRMS — Hybrid Mail Release Readiness

**Date:** 2026-12-17
**Verdict:** ⚠️ **READY FOR STAGING / LIVE CREDENTIAL VERIFICATION ONLY** — local implementation, security tests, module integrations, and localhost UI checks are complete (10/10 Vitest files, 78/78 tests passed, 0 TypeScript errors); live external OAuth/SMTP provider delivery and distributed rate limiting remain before production rollout.

## Readiness checklist

| Area | Status | Evidence / Notes |
|---|---|---|
| Phase 0 forensic audit completed | ✅ | `MAIL_FORENSIC_AUDIT.md` |
| Default Mail works without external addon purchase (unit-level) | ✅ | 20/20 hybrid tests; `platform` sender always listed; no addon gating on platform send |
| External providers remain optional and addon-gated | ✅ | `MailEntitlementService` + API gates + UI presets; tests for entitlement |
| Centralized delivery engine used by all **new** business sends | ✅ | `mail-delivery.service.ts`, `/api/mail/send`, `/api/email/send` |
| Tenant + user sender defaults work | ✅ (tested + DevTools MCP) | `MailPreferencesCard` & `tenant-mail-settings` + routing hierarchy tests |
| Sender dropdown in implemented email composers | ✅ (tested + Playwright MCP) | `MailComposeModal`, `SendProposalDialog`, `ModuleEmailSendDialog` (`invoices`, `purchases`, `crm`, `helpdesk`, `projects`, `hr/payroll/payslips`), `VideoConferencingSchedulerPanel` |
| Tenant module routing | ✅ | API + UI + routing tests |
| Authentication mail remains independent | ✅ (existing) | Existing `lib/email.ts` platform transactional flows unchanged; engine transactional classification forces platform |
| Employee identities not duplicated | ✅ | Duplicate connection `409` guard tested; shared mailbox references existing account |
| Shared mailbox permissions & validation | ✅ (tested) | Explicit user/role authorization + `400 INVALID_SHARED_MAILBOX_USER` cross-tenant check in `mail-hybrid-security.test.ts` |
| Business modules integrated into centralized engine | ✅ (tested + UI) | CRM proposals & contacts, HR workflows (24 events), Finance invoices & receipts, Payroll confidential payslips, Procurement POs, Helpdesk, Projects, Training, Performance, Video Conferencing ICS invites (`lib/email.ts` auth/billing/calendar reminders & `todo-notification.service.ts` remain on transactional helpers) |
| No unauthorized sender or undecryptable mailbox selectable | ✅ (tested + DevTools MCP) | `403 MAIL_SENDER_NOT_AUTHORIZED`; undecryptable ciphers downgraded to `reauth_required` / `selectable: false` |
| Explicit DENY rules respected | ✅ (tested) | `permissionGate` DENY precedence tested via HTTP route integration test (`mail-hybrid-security.test.ts`) |
| Tenant isolation verified | ✅ | Existing isolation extension + cross-tenant user/sender tests |
| Existing provider integrations remain functional | ✅ (regression tests) | 78/78 tests across 10 mail + conferencing suites pass |
| Delivery/failure statuses auditable | ✅ | `OutboxEvent` MAIL_DELIVERY + AuditService + admin UI |
| Automated tests pass | ✅ (mocked) | 10/10 files, 78/78 tests passed; live provider tests not run |
| Implementation reports complete | ✅ | Updated docs under `docs/` |
| Live external provider verification (real accounts) | 🚫 **BLOCKED** | Requires authorized test accounts/credentials |
| Localhost browser UI/API checks | ✅ (DevTools & Playwright MCP) | `/settings/email-accounts`, `/email` empty Default Mail compose, `/me/helpdesk`, `/me/projects`, `/me/calendar`, and role-guard redirects verified with 0 console errors (Tenant Owner/Super Admin walkthrough pending interactive login) |
| Database schema change approval | ⏳ Not required now; proposal only | `MAIL_DATABASE_CHANGE_PROPOSAL.md` |

## Blockers before production

1. **Live provider verification** with authorized test accounts (Gmail, Microsoft 365/Outlook, Zoho, custom IMAP/SMTP) and live platform SMTP send against approved test recipients — do not certify production on mocked tests alone.
2. **Distributed rate limiting** (replace in-process Map in `mail.routes.ts`) for multi-instance/Vercel deployment.
3. **Interactive Tenant Owner / Super Admin browser walkthrough** of `/tenant/addon` and `/tenant/mail-settings` + Finance/Procurement/CRM UI actions with full admin permissions.
4. **Evaluate migrating remaining legacy helpers** (`todo-notification.service.ts`, calendar reminder emails in `lib/email.ts`, pre-existing `newsletter.service.ts` stub, `external-gateways.service.ts`) if they should report in `OutboxEvent` `MAIL_DELIVERY`.
5. **Decide on schema normalization** (`MAIL_DATABASE_CHANGE_PROPOSAL.md`) — not required for current functionality.

## Known behavioural changes to communicate

- External mailbox connections (Gmail, IMAP, POP3, SMTP, Yahoo, GoDaddy, Hostinger, Titan) now require `email-box` add-on or a matching provider add-on.
- `POST /api/email/send` and HR workflow emails now use hybrid sender routing (platform default identity + tenant display name/signature) rather than raw tenant SMTP configuration for the From identity.

## Compliance with execution governance

- ✅ No duplicate Mail module created; existing services/models/adapters reused.
- ✅ No duplicate Prisma models created; no schema changes or migrations run.
- ✅ No new encryption system introduced; existing `user-email-crypto.service.ts` reused.
- ✅ Tenant isolation registry / dynamic proxy respected.
- ✅ No fake provider integrations; no simulated delivery reported as real.
- ✅ No hardcoded credentials; credentials remain encrypted.
- ✅ No production data/env changes; no git commit/push/merge/deploy.
