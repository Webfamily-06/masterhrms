# MasterHRMS — Mail Module Complete Forensic Audit

**Audit Date:** 2026-12-16  
**Repository:** `C:\Users\TSV Global Solutions\Documents\hrms` (`CMS/`, `server/`, `server/prisma/`)  
**Verification Basis:** Direct source inspection across frontend components, Express routers, mail adapters, Prisma schema, workers/crons, and backend Vitest suite (`3/3` mail suites passing: `17` unit tests).

---

## Summary Classification Tally

| Classification | Count | Scope |
|---|---|---|
| `IMPLEMENTED_AND_VERIFIED` | 12 | Core OAuth callback/refresh lifecycle, SMTP/Graph/Zoho/IMAP/POP3 send & fetch primitives, MIME attachment parsing/download, pagination backend/UI, outbox schema, encryption/SSRF guards |
| `IMPLEMENTED_BUT_UNVERIFIED` | 6 | End-to-end live authenticated provider runs (Gmail/Outlook/Zoho/Yahoo with real tenant credentials), Resend API runtime dispatch, MCP JSON-RPC `initialize` test |
| `PARTIALLY_IMPLEMENTED` | 11 | Mailboxes (`Archive`/`Important`/`Snoozed`/`All Mail` UI tabs), Conversation Threading, HTML Print/Headers, Drafts persistence (`localStorage` only), Calendar/CRM/Tasks/Projects linkages, Email Templates parity, Navigation RBAC/breadcrumbs |
| `BROKEN` | 3 | Newsletter campaign dispatch (`status = "SENT"` stub without sending), Auth email double-send race (queued + immediate direct send), Email Outbox polling worker not started in `server/src/index.ts` |
| `NOT_IMPLEMENTED` | 15 | Rich WYSIWYG Composer, Signatures (multi/default/reply), Undo Send & Schedule Send, Autocomplete Contact Picker, Custom Folders CRUD, Labels & Rules/Filters Engine, Search Operator parser (`from:`, `has:attachment`, etc.), Snooze & OOO Auto-Responder, Background Mailbox Polling Worker, AI Email Assistant (real LLM), HRMS/CRM/Project/Task/Calendar one-click conversion drawer |
| `NEEDS_SECURITY_REVIEW` | 2 | Missing admin role/UI guard on `/tenant/mail-templates`, missing addon guard on `/api/ai/ask` & `/api/ai/generate-content` |

---

## Feature-by-Feature Audit Matrix

### 1. User Webmail Client (`/email`)
- **Feature name:** Personal Multi-Account Mailbox Client
- **Frontend file path:** `CMS/src/app/(workspace)/email/page.tsx`, `CMS/src/components/email/mailbox-client.tsx`, `CMS/src/components/email/email-html-frame.tsx`
- **Backend file path:** `server/src/routes/user-email-accounts.routes.ts`, `server/src/services/email/mail-cache.service.ts`
- **API endpoint:** `GET /api/user/email-accounts/:id/messages`, `GET /:id/messages/:uid`, `POST /:id/messages/bulk`, `POST /:id/send`, `POST /:id/sync`
- **Database model:** `UserEmailAccount`, `UserEmailFolder`, `UserEmailMessage`
- **Current implementation:** 3-pane workspace with folder navigation (`INBOX`, `Sent`, `Drafts`, `Archive`, `Trash`, `Spam`), account switcher with avatars, pagination (`25/50` + jump page + `+Load Older`), checkbox multi-select, bulk Read/Unread/Star/Archive/Trash/Delete, undo toast, sandboxed `EmailHtmlFrame` + inline `cid:` blob loader, multipart attachment upload/preview/download, and `Cc`/`Bcc` fields.
- **Actual functionality:** Core CRUD, pagination, bulk actions, MIME rendering, and Graph/IMAP/POP3/Zoho message retrieval work at unit/build level; live external inbox E2E awaits real tenant credentials.
- **Identified gaps:**
  - Drafts use browser `localStorage` (`hrms_local_mail_drafts`) instead of server DB/Drafts sync.
  - No `conversationId` thread grouping UI (expand/collapse thread messages).
  - Plain `<Textarea>` composer instead of Rich WYSIWYG editor, signatures, Undo Send, and Schedule Send.
  - Missing `Starred` (left rail folder item), `Snoozed`, `Important`, `All Mail`, Print Email, View Original Headers, Download All Attachments, Contact Autocomplete, Custom Folders/Labels/Rules, and MasterHRMS CRM/Task/Project/Calendar/AI drawer.
  - Breadcrumb in `email/page.tsx` hardcodes `/hr/dashboard`.
- **Dependencies:** `mailparser`, `multer`, `EmailHtmlFrame`, `MailCacheService`
- **Recommended implementation:** Upgrade Composer, Reader, Search Parser, Thread View, Labels/Folders/Rules, Snooze/OOO, and CRM/Task/Calendar/AI actions cleanly onto `UserEmailMessage` / new additive Mail organization tables.
- **Status:** `PARTIALLY_IMPLEMENTED`

---

### 2. Multi-Provider Account Onboarding (10 Free & Pro Providers)
- **Feature name:** Free (IMAP / POP / Gmail) & Pro Add-on (Outlook, Zoho, GoDaddy, Hostinger, Titan, Yahoo, iCloud) Connection Flow
- **Frontend file path:** `CMS/src/components/email/email-quick-connect.tsx`, `CMS/src/lib/email-provider-presets.ts`, `CMS/src/components/email/mail-provider-icon.tsx`, `CMS/src/components/addons/AddonConnectModalShowcase.tsx`
- **Backend file path:** `server/src/routes/user-email-accounts.routes.ts`, `server/src/services/email/mail-oauth.service.ts`
- **API endpoint:** `GET /api/user/email-accounts/oauth/providers`, `POST /api/user/email-accounts/oauth/:provider/authorize`, `GET /api/oauth/mail/:provider/callback`, `POST /api/user/email-accounts`, `POST /:id/test-incoming`, `POST /:id/test-outgoing`, `POST /:id/disconnect`
- **Database model:** `UserEmailAccount`, `Setting` (`oauth` group)
- **Current implementation:** Ordered 10-provider catalog with Free vs Paid Add-on lock gates, external-tab OAuth flow via `BroadcastChannel` (`mail-oauth-bridge.ts`), listed-provider manual bypass prevention, SSRF validation, AES-256-GCM credential encryption, and OAuth token revocation/disconnect.
- **Actual functionality:** Enforces Free vs Pro add-on entitlements consistently on UI and API; verifies incoming/outgoing connectivity before marking connected.
- **Identified gaps:**
  - `addon-navigation.ts` / `navigation-resolver.ts` omit `"email-box"` and mail addon entries from `ROUTE_ENTITLEMENT_MAP`.
  - `user-email-accounts-settings.tsx` line 392 copy still mentions `/apps/email` instead of `/email`.
  - Account-level signatures, custom sync intervals, and storage usage indicators are not persisted on `UserEmailAccount`.
- **Dependencies:** `checkTenantEntitlement`, `user-email-crypto.service.ts`, `mail-oauth-bridge.ts`
- **Recommended implementation:** Extend `UserEmailAccount` with per-account signatures, sync frequency preference, and quota/usage tracking; fix stale `/apps/email` copy and `navigation-resolver.ts` mappings.
- **Status:** `IMPLEMENTED_AND_VERIFIED`

---

### 3. Microsoft Graph M365 / Outlook OAuth Adapter
- **Feature name:** Microsoft Graph API OAuth 2.0 Lifecycle, Delta Sync, Avatar & Mutations
- **Frontend file path:** `CMS/src/components/email/mailbox-client.tsx`, `CMS/src/components/email/email-quick-connect.tsx`
- **Backend file path:** `server/src/services/email/microsoft-graph-mail.adapter.ts`, `server/src/services/email/mail-status.types.ts`
- **API endpoint:** `/api/oauth/mail/microsoft/callback`, `/api/user/email-accounts/:id/*`
- **Database model:** `UserEmailAccount`, `UserEmailFolder`, `UserEmailMessage`
- **Current implementation:** Validates JWT audience/scopes (`User.Read`, `Mail.Read`, `Mail.ReadWrite`, `Mail.Send`), detects Entra `#EXT#` consumer/guest UPN mismatch (`MICROSOFT_EXT_GUEST_NO_MAILBOX`), runs single-flight refresh with lock, handles HTTP 401/410 delta reset, persists `nextPageToken` for 20k+ older history backfill, fetches `/me/photo/$value` avatar, downloads attachments, and executes PATCH/move/DELETE mutations.
- **Actual functionality:** Thoroughly tested in `server/src/tests/microsoft-graph-mail.test.ts` (8/8 tests passed).
- **Identified gaps:**
  - No Microsoft Graph change-notification webhook (`/api/webhooks/mail/microsoft`) or scheduled background polling worker (`mailSyncCron`).
  - No Graph calendar meeting invitation response helper (`/me/events/:id/accept|tentativelyAccept|decline`).
  - No dedicated Graph folder create/rename/delete (`/me/mailFolders`).
- **Dependencies:** Azure App Client ID/Secret in `Setting` (`oauth.microsoft_*`)
- **Recommended implementation:** Add Graph folder CRUD endpoints, calendar RSVP bridge, and background polling cron respecting `tokenExpiresAt` and `REAUTH_REQUIRED` guards.
- **Status:** `IMPLEMENTED_AND_VERIFIED`

---

### 4. IMAP / POP3 / SMTP Protocol Adapter & MIME Engine
- **Feature name:** Custom Socket IMAP/POP3 Client & Nodemailer SMTP/XOAUTH2 Transport
- **Frontend file path:** `CMS/src/components/email/mailbox-client.tsx`, `CMS/src/components/email/email-quick-connect.tsx`
- **Backend file path:** `server/src/services/email/user-mail-client.service.ts`, `server/src/services/email/mail-mime.helper.ts`
- **API endpoint:** `/api/user/email-accounts/:id/*`
- **Database model:** `UserEmailAccount`, `UserEmailFolder`, `UserEmailMessage`
- **Current implementation:** Supports SSL/TLS + STARTTLS upgrades, XOAUTH2 (Google/Yahoo), RFC2047 subject/sender decoding, binary-safe IMAP literal byte slicing, `mailparser` (`simpleParser`) extraction of HTML/text/`cid:`/attachments, sequence window pagination, IMAP `UID SEARCH`, and IMAP/POP3 delete/flag mutations.
- **Actual functionality:** Verified by `server/src/tests/mailbox-enterprise.test.ts` (`6/6` passed).
- **Identified gaps:**
  - No IMAP `CREATE` / `RENAME` / `DELETE` folder commands.
  - POP3 has no UIDL persistent deduplication map (relies on sequence numbers, which shift when older messages are deleted).
  - Outbound `sendSmtp` doesn't attach `icalEvent` for meeting invites or force `xMailer: false`.
  - No MIME raw headers endpoint (`View Original Headers`) exposing full SMTP `Authentication-Results`, `Received`, `Message-ID`.
- **Dependencies:** `nodemailer`, `mailparser`, `validateHostForSsrf`
- **Recommended implementation:** Add `UIDL` tracking on POP3, raw headers inspection endpoint, IMAP `CREATE`/`RENAME`/`DELETE` folder commands, `xMailer: false`, and `icalEvent` option.
- **Status:** `IMPLEMENTED_AND_VERIFIED`

---

### 5. Zoho Mail OAuth Adapter
- **Feature name:** Multi-Region Zoho Mail REST API OAuth Adapter (`com`, `in`, `eu`, `com.au`, `jp`)
- **Frontend file path:** `CMS/src/components/email/email-quick-connect.tsx`
- **Backend file path:** `server/src/services/email/mail-oauth.service.ts`
- **API endpoint:** `/api/user/email-accounts/oauth/zoho/authorize`, `/api/oauth/mail/zoho/callback`, `/api/user/email-accounts/:id/*`
- **Database model:** `UserEmailAccount`, `UserEmailFolder`, `UserEmailMessage`
- **Current implementation:** Exchanges multi-region Zoho tokens, lists folders/messages with `start`/`limit`/`searchKey`, reads content + `attachmentinfo` + binary attachments, uploads multipart attachments, and executes `updatemessage`/`deletemessage`.
- **Actual functionality:** Code paths implemented cleanly; untested against live external Zoho region accounts without credentials.
- **Identified gaps:** Zoho token refresh handling on expired 1-hour access tokens should mirror Graph's proactive refresh inside `resolveValidOAuthToken`, plus custom folder create/rename support.
- **Dependencies:** `ZOHO_REGION_ENDPOINTS`, Zoho OAuth creds in `Setting`
- **Recommended implementation:** Verify Zoho refresh-token rotation path and add Zoho folder CRUD.
- **Status:** `IMPLEMENTED_BUT_UNVERIFIED`

---

### 6. Platform Outbound Mailers, Deliverability, Outbox & Crons
- **Feature name:** Transactional OTP, HR Workflow, Subscription & Notification Email Dispatchers
- **Frontend file path:** `CMS/src/app/(workspace)/tenant/mail-templates/page.tsx`, `CMS/src/app/super/email-templates/page.tsx`
- **Backend file path:** `server/src/lib/email.ts`, `server/src/lib/email-deliverability.ts`, `server/src/services/factories/mailer.factory.ts`, `server/src/services/email-outbox.service.ts`, `server/src/services/hr-workflow-email.service.ts`, `server/src/routes/email.routes.ts`, `server/src/routes/hr-mail-templates.routes.ts`, `server/src/routes/workspace.routes.ts`
- **API endpoint:** `POST /api/email/send`, `GET/PUT /api/workspace/email-templates`, `GET/PUT/POST /api/hr/mail-templates/*`
- **Database model:** `OutboxEvent`, `Setting`, `CmsPage`, `TenantMailTemplate`
- **Current implementation:** `email-deliverability.ts` aligns `From` with SMTP domain, sets `EHLO` hostname, escapes plain text cleanly, and removed `X-Priority`/`X-Mailer` spam triggers in `email.ts` & `mailer.factory.ts`.
- **Actual functionality:** Direct SMTP works; however queued `OutboxEvent` retries stall when no polling worker is mounted, auth emails double-send, Resend driver is bypassed in `email.ts`/`email.routes.ts`/`hr-workflow-email.service.ts`, and `TenantMailTemplate` vs `CmsPage` split template persistence.
- **Identified gaps:**
  - `EmailOutboxService.startWorker()` is not invoked in `server/src/index.ts`.
  - Auth/welcome/password-change functions both queue to `EmailOutboxService` AND call `transporter.sendMail()`, causing duplicate emails.
  - Raw `nodemailer` calls bypass `MailerFactory` (missing Resend support & pool reuse).
  - `/tenant/mail-templates` lacks client-side admin role guard & server-side `isTenantAdminOnlyRoute` check; `/hr/mail-templates` UI page does not exist.
- **Dependencies:** `nodemailer`, `MailerFactory`, `SettingsService`
- **Recommended implementation:** Start `EmailOutboxService.startWorker()` in `server/src/index.ts` (outside serverless), deduplicate auth email dispatch via `MailerFactory`, route all transactional mail through `MailerFactory`, and unify template reads/writes.
- **Status:** `BROKEN`

---

### 7. Newsletter & Marketing Email Dispatch
- **Feature name:** Tenant Newsletter Subscribers & Campaign Blaster
- **Frontend file path:** None dedicated in Mail
- **Backend file path:** `server/src/routes/newsletter.routes.ts`, `server/src/services/newsletter.service.ts`, `server/src/routes/campaigns.routes.ts`
- **API endpoint:** `/api/newsletter/stats|subscribers|unsubscribe|campaigns|campaigns/:id/send`
- **Database model:** `Setting` (`group: "newsletter"`), `MarketingCampaign`
- **Current implementation:** CRUD for subscribers and campaign records in JSON settings.
- **Actual functionality:** `NewsletterService.sendCampaign()` only updates JSON status to `"SENT"` without sending any real emails or processing `"SCHEDULED"` dates.
- **Identified gaps:** Entire outbound queue/batch loop & unsubscribe-token enforcement are unimplemented.
- **Dependencies:** `EmailOutboxService` / `MailerFactory`
- **Recommended implementation:** Wire `NewsletterService.sendCampaign()` into `EmailOutboxService` / `MailerFactory` respecting unsubscribe status.
- **Status:** `BROKEN`

---

### 8. Organization (Custom Folders, Color Labels, Filter Rules)
- **Feature name:** User Folders CRUD, Color Labels, Automated Inbox Filter Rules
- **Frontend file path:** Minimal (`More` read-only synced folders in `mailbox-client.tsx`)
- **Backend file path:** Read-only folder listing in `user-email-accounts.routes.ts`
- **API endpoint:** `GET /api/user/email-accounts/:id/folders` (no `POST/PATCH/DELETE` folders, no labels, no rules)
- **Database model:** `UserEmailFolder` only (no Label or MailRule model)
- **Current implementation:** Lists synced folders only.
- **Actual functionality:** Users cannot create/rename/delete folders, create color-coded labels, tag emails with multiple labels, or define automated filter rules.
- **Identified gaps:** Missing DB models, backend CRUD + rule evaluator engine during sync, and UI management dialogs/chips.
- **Dependencies:** Sync engine, `MailCacheService`, provider adapters
- **Recommended implementation:** Add `UserEmailLabel`, `UserEmailMessageLabel`, and `UserEmailRule` Prisma models, run rule evaluation idempotently on newly synced messages, and build Folder/Label/Rule UI inside Mailbox Settings & toolbar.
- **Status:** `NOT_IMPLEMENTED`

---

### 9. Search Operators & Productivity (Snooze, Templates, OOO, Contacts, Block/Mute, Priority Inbox)
- **Feature name:** Advanced Mail Search, Snooze, Quick Templates, Auto-Replies/OOO, Contacts, Block/Mute
- **Frontend file path:** Basic search input + filter pills in `mailbox-client.tsx`
- **Backend file path:** Basic `q` substring filter in `mail-cache.service.ts` & `IMAP UID SEARCH`
- **API endpoint:** `GET /api/user/email-accounts/:id/messages?q=...`
- **Database model:** `UserEmailMessage` (lacks `snoozedUntil`, `isMuted`, `category`/`priorityBucket`, `blocked` table, `scheduledAt` queue, signatures table, templates table)
- **Current implementation:** Single substring search against subject/from/snippet + `All/Unread/Starred/Files/Drafts` tabs.
- **Actual functionality:** Operators (`from:`, `to:`, `subject:`, `has:attachment`, `is:unread`, `is:starred`, `after:`, `before:`, `filename:`), snooze wakeups, OOO/blocked senders, templates, and contact groups do not exist in Mail.
- **Identified gaps:** Full operator parser, Snooze scheduler, Scheduled Send / Undo Send queue, OOO responder config, Blocked Senders list, Email Signatures, Email Quick Templates, and Recipient Autocomplete combining HR Employees + CRM Contacts + Workspace Customers + Personal Contacts.
- **Dependencies:** `UserEmailAccount`, `UserEmailMessage`, `CalendarEvent`, `CrmContact`, `Employee`
- **Recommended implementation:** Add structured search query parser + additive tables/columns (`UserEmailSignature`, `UserEmailQuickTemplate`, `UserEmailScheduledSend`, `UserEmailBlockedSender`, `UserEmailContact`), UI filter builder, Snooze/Schedule background sweep, and Undo Send grace window.
- **Status:** `NOT_IMPLEMENTED`

---

### 10. MasterHRMS Cross-Module Integrations (HRMS, CRM, Projects, Tasks, Calendar) & AI Email Assistant
- **Feature name:** Convert Email to Task/Project/CRM Lead/Contact/Calendar Meeting + AI Email Copilot
- **Frontend file path:** None in Mail (`AICopilotWidget` / `AIContentGeneratorModal` exist globally; CRM/Todo/Projects/Calendar forms live in their own pages)
- **Backend file path:** Existing authoritative endpoints:
  - `POST /api/todos` (`todos.routes.ts`)
  - `POST /api/crm/leads`, `POST /api/crm/contacts`, `POST /api/crm/deals` (`crm.routes.ts`)
  - `GET /api/projects/workspace`, `POST /api/projects/:id/tasks` (`projects.routes.ts`)
  - `POST /api/calendar/events` (`calendar.routes.ts`)
  - `TenantAiGatewayService` (`ai-gateway.service.ts`) + `requireAddon("ai-assistant")` (`entitlements.ts`)
- **API endpoint:** None linking `UserEmailMessage` to those entities yet (`linkedEntityType`/`linkedEntityId` not stored)
- **Database model:** Missing `UserEmailEntityLink` (or link metadata) and AI Email Assistant routes
- **Current implementation:** Target module APIs exist independently, and `TenantAiGatewayService` resolves encrypted OpenAI/Anthropic/Gemini tenant credentials with PII redaction and token budgets (`ai-assistant.routes.ts` currently returns mock template text instead of calling `TenantAiGatewayService`).
- **Actual functionality:** Users cannot summarize emails, draft/rewrite/translate replies with real AI, extract action items/dates, or convert an email into a Task, CRM Lead/Contact, Project Task, or Calendar Event from `/email`.
- **Identified gaps:** Missing unified Mail-to-Module conversion endpoints + `UserEmailEntityLink` tracking, and missing real LLM Mail AI service guarded by `requireAddon("ai-assistant")`.
- **Dependencies:** `todos.routes.ts`, `crm.routes.ts`, `projects.routes.ts`, `calendar.routes.ts`, `TenantAiGatewayService`
- **Recommended implementation:** Reuse exact existing creation APIs + RBAC (`requirePermission`, `requireCoreModule`) and wire a dedicated real-LLM `MailAiService` calling OpenAI/Anthropic/Gemini through `TenantAiGatewayService.resolveRuntimeCredentials()` with PII redaction and token accounting, strictly gated behind `requireAddon("ai-assistant")` and requiring explicit user approval before inserting/sending.
- **Status:** `NOT_IMPLEMENTED`
