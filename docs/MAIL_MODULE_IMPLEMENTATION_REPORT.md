# MasterHRMS Mail Module Implementation Report

## 1. Executive Summary
The MasterHRMS Mail Module has been upgraded across PostgreSQL/Prisma, Express API services/workers, and the Next.js frontend to deliver a complete multi-account enterprise Webmail client (`/email` and `/settings/email-accounts`) deeply integrated with MasterHRMS To-Dos, Projects, CRM Leads/Contacts, Workspace Calendar, and the Tenant AI Gateway, while preserving Free (`IMAP`/`POP3`/`SMTP`/`Gmail`) vs Pro Add-on (`Outlook`, `Zoho`, `GoDaddy`, `Hostinger`, `Titan`, `Yahoo`, `iCloud`) entitlement rules.

---

## 2. Database & Migration Changes
- **Schema (`server/prisma/schema.prisma`) & Migration (`server/prisma/migrations/20261216110000_complete_webmail_features_and_links/migration.sql`)**:
  - Extended `UserEmailAccount` with `storageUsedBytes`, `storageQuotaBytes`, `oooEnabled`, `oooSubject`, `oooBody`, `oooStartAt`, `oooEndAt`, `undoSendSeconds`, `syncIntervalMinutes`, `blockedSendersJson`, `mutedThreadsJson`.
  - Extended `UserEmailMessage` with `isImportant`, `isDraft`, `category`, `snoozedUntil`, `preSnoozeFolderKey`, `labelsJson`, `rawHeadersText` and supporting indexes.
  - Added 7 new multi-tenant models:
    1. `UserEmailLabel`
    2. `UserEmailRule`
    3. `UserEmailSignature`
    4. `UserEmailTemplate`
    5. `UserEmailContact`
    6. `UserEmailScheduledSend`
    7. `UserEmailEntityLink`
- Applied cleanly to PostgreSQL via `npx prisma db execute` and regenerated Prisma Client `v5.22.0`.

---

## 3. Backend Services, Adapters & Routes Implemented
1. **Platform Mail Delivery & Outbox Reliability**:
   - `server/src/services/email-outbox.service.ts`: Propagates `payload._metadata.scope` to `MailerFactory.sendMail` during asynchronous outbox delivery.
   - `server/src/lib/email.ts`: Removed duplicate direct synchronous Nodemailer dispatches in verification, welcome, and password-changed mailers so emails route cleanly through `EmailOutboxService.queueEmail`.
   - `server/src/services/newsletter.service.ts`: Enqueues real per-recipient newsletter emails via `EmailOutboxService.queueEmail` instead of only toggling `status = "SENT"`.
2. **Protocol & OAuth Adapters**:
   - `server/src/services/email/mail-mime.helper.ts`: Extracts `rawHeadersText` and `internetMessageId` during RFC822 MIME parsing.
   - `server/src/services/email/user-mail-client.service.ts`: Exposes `rawHeadersText` & `internetMessageId`, sets `xMailer: false`, supports optional `icalEvent`, supports extended mutations (`mark_important`, `unmark_important`, `report_spam`, `not_spam`, `restore`, `apply_label`, `remove_label`, `snooze`), and adds `manageImapFolder` (`create`, `rename`, `delete`).
   - `server/src/services/email/microsoft-graph-mail.adapter.ts`: Selects `internetMessageId`, `conversationId`, `internetMessageHeaders` -> `rawHeadersText`, handles extended mutations in cache + Graph, and adds `manageFolder`.
   - `server/src/services/email/mail-oauth.service.ts`: Passes `ExtendedMailAction` + `label` + `snoozedUntil` through `mutateMessagesOAuth` and adds `manageFolderOAuth` across Microsoft Graph, Zoho Mail API, and Google/Yahoo IMAP.
3. **Cache, Search, Rules, AI & Background Worker**:
   - `server/src/services/email/mail-cache.service.ts`: Virtual views (`Starred`, `Important`, `Unread`, `All`, `Snoozed`), `category` classification (`primary`, `updates`, `promotions`), `parseMailSearchQuery` operator filtering, `applyLocalMutation`, `getConversationThread`, and `MailRulesService` invocation on INBOX syncs.
   - `server/src/services/email/mail-rules-and-search.service.ts`: Parses Gmail/Outlook search operators, classifies messages, detects `.ics`/meeting invites (`detectCalendarInviteInEmail`), and evaluates blocked senders, muted threads, and filter rules inside tenant scope.
   - `server/src/services/email/mail-ai.service.ts`: Implements real `TenantAiGatewayService` calls (`summarize`, `draft_reply`, `rewrite`, `translate`, `extract_actions`) with PII redaction and token budget enforcement; fails closed with `AI_GATEWAY_NOT_CONFIGURED`.
   - `server/src/services/email/mail-background-worker.service.ts`: Sweeps due `UserEmailScheduledSend` jobs (`undo_grace` & `scheduled`), wakes expired snoozes back to `preSnoozeFolderKey`, and executes periodic mailbox syncs with concurrency locks (`startWorker` / `stopWorker` wired into `server/src/index.ts` alongside `EmailOutboxService`).
4. **Express API Endpoints**:
   - `server/src/routes/user-email-features.routes.ts` mounted onto `userEmailAccountsRouter` (`server/src/routes/user-email-accounts.routes.ts`): Covers labels, templates, contacts, cross-module recipient autocomplete (`Employee` + `CrmContact` + `Customer` + `UserEmailContact`), summary, conversation threads, ZIP bulk attachment download (`archiver`), snooze, mute, block-sender, entity links, DB drafts, undo/scheduled sends, remote folder CRUD, filter rules, signatures, OOO/preferences, and `requireAddon("ai-assistant")` AI route.

---

## 4. Frontend Reengineering, Navigation & RBAC Fixes
1. **Modular Enterprise Webmail Components (`CMS/src/components/email/`)**:
   - `recipient-autocomplete-input.tsx`: Multi-chip email selector querying `/user/email-accounts/autocomplete-recipients`.
   - `rich-email-editor.tsx`: Sanitized WYSIWYG HTML composer (formatting, font size, colors, lists, hyperlinks, tables, inline images).
   - `mail-compose-modal.tsx`: Minimize/Maximize modal, To/Cc/Bcc chips, drag-and-drop attachments, DB draft autosave, discard confirmation, signature/template pickers, Undo Send countdown toast, Schedule Send, and AI Write trigger.
   - `mail-organization-dialogs.tsx`: Tabs for Filter Rules, Signatures, Templates, Contacts, Color Labels, Preferences/OOO/Blocklist, plus `MailHeadersDialog`.
   - `mail-utility-panel.tsx`: MasterHRMS side-panel drawer for **AI Assistant**, **Convert to Task** (`/todos` or `/projects/:id/tasks`), **CRM** (`/crm/leads`, `/crm/contacts`, `/user/email-accounts/contacts`), **Calendar Event** (`/calendar/events`), and **Linked Records** (`UserEmailEntityLink`).
   - `mailbox-client.tsx`: Redesigned `/reanimate` 3/4-column workspace with `+ Compose`, multi-account switcher, Mailboxes (`Inbox`, `Starred`, `Snoozed`, `Sent`, `Drafts`, `Archive`, `Spam`, `Trash`, `Important`, `All Mail`), Custom Folders, Labels, Storage quota bar, Priority Inbox tabs (`All`, `Primary`, `Updates`, `Promotions`), search operators, bulk actions, expandable conversation threads, `Download All (.zip)`, and responsive mobile drawers.
2. **Navigation, Breadcrumbs, Add-ons & Route Guards**:
   - `CMS/src/app/(workspace)/email/page.tsx` & `CMS/src/app/(workspace)/settings/email-accounts/page.tsx`: Dynamic portal-aware breadcrumbs (`Super Admin` -> `/super`, `Tenant Admin` -> `/tenant/dashboard`, `HR` -> `/hr/dashboard`, `Employee` -> `/me/dashboard`).
   - `CMS/src/components/settings/user-email-accounts-settings.tsx`: Updated stale `/apps/email` reference to `/email`.
   - `CMS/src/lib/breadcrumb-registry.ts`: Added `/email` and `/settings/email-accounts`.
   - `CMS/src/lib/navigation-resolver.ts`: Added `email-box` and mail add-on aliases/display metadata (`outlook-mail`, `zoho-mail`, `godaddy-mail`, `hostinger-mail`, `titan-mail`, `yahoo-mail`, `icloud-mail`).
   - `CMS/src/components/layout/WorkspaceShell.tsx` & `CMS/src/app/(workspace)/tenant/mail-templates/page.tsx`: Enforced admin authorization guard (`isTenantAdminOnlyRoute` + client `AccessDenied`) on `/tenant/mail-templates` and added Mail Inbox / Email Accounts entries to global search.
