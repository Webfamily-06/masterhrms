# MasterHRMS — Mail Module Gap Analysis & Execution Roadmap

**Date:** 2026-12-16  
**Baseline Reference:** [MAIL_MODULE_COMPLETE_AUDIT.md](./MAIL_MODULE_COMPLETE_AUDIT.md)  
**Target Architecture:** Modern Webmail (`/reanimate` reference) + Native MasterHRMS Integrations (HRMS, CRM, Projects, Tasks, Calendar, Contacts, AI Assistant).

---

## 1. Prioritized Gap Register

### P0 — Broken Functionality, Data Integrity & Security Gaps (Fix First)
1. **Background Email Outbox Worker Never Started (`BROKEN`):**
   - `server/src/index.ts` starts `OutboxService.startProcessor(3000)` (which skips `entityType === "EMAIL"`) and never calls `EmailOutboxService.startWorker()`. Pending/retry email records can remain stalled.
   - *Fix:* Start `EmailOutboxService.startWorker()` in non-serverless server boot and stop gracefully on shutdown.
2. **Auth / Welcome / Password-Change Double Email Dispatch (`BROKEN`):**
   - `sendEmailVerificationEmail`, `sendWelcomeEmail`, and `sendPasswordChangedEmail` in `server/src/lib/email.ts` BOTH call `EmailOutboxService.queueEmail()` AND immediately invoke `transporter.sendMail()`, sending duplicates to users.
   - *Fix:* Route direct send cleanly or record idempotency properly (`SENT` vs `QUEUED`) and unify all transactional mail through `MailerFactory` (so Resend driver works everywhere too).
3. **Admin & Entitlement Guard Gaps (`NEEDS_SECURITY_REVIEW`):**
   - `WorkspaceShell.tsx` omits `/tenant/mail-templates` from `isTenantAdminOnlyRoute`, and `TenantMailTemplatesPage` renders without client-side admin role verification.
   - `CMS/src/lib/navigation-resolver.ts` omits mail add-on aliases (`email-box`, `outlook-mail`, `zoho-mail`, `godaddy-mail`, `hostinger-mail`, `titan-mail`, `yahoo-mail`, `icloud-mail`).
   - `/api/ai/ask` and `/api/ai/generate-content` lack addon guards; our new Mail AI endpoints MUST strictly enforce `requireAddon("ai-assistant")` + tenant AI budget/PII redaction and never use `/api/ai/generate-content`'s mock output.
4. **Newsletter Campaign Dispatch Stub (`BROKEN`):**
   - `NewsletterService.sendCampaign()` marks status `SENT` without dispatching mail. Fix via `EmailOutboxService`/`MailerFactory` respecting unsubscribes.
5. **Dual HR Template Storage (`PARTIALLY_IMPLEMENTED`):**
   - Reconcile `TenantMailTemplate` vs `CmsPage` reads/writes or clearly document & sync them so edits in `/tenant/mail-templates` reflect across both paths.

---

### P1 — Essential Webmail Parity (Mailbox, Composer, Organization, Sync, Search)
1. **Standard Mailboxes & Operations Completion:**
   - Expose **Starred**, **Snoozed**, **Important**, **All Mail**, and **Unread** views cleanly in both sidebar and query backend.
   - Add **Mark Important**, **Report Spam / Not Spam**, **Restore from Trash**, **Download All Attachments (ZIP)**, **Print Email**, and **View Original Headers / Message Details** (`internetMessageId`, raw headers, SPF/DKIM summary when present).
2. **Conversation Threading & Draft Synchronization:**
   - Group messages sharing non-empty `conversationId` or normalized `Re:/Fwd:` subject thread when Threading View is enabled, with expand/collapse accordion per message in thread and thread-level reply/archive/delete.
   - Persist server-synced & local drafts cleanly in DB (`UserEmailDraft` / `UserEmailMessage` `folderKey = "Drafts"`), with autosave, recovery across sessions, and zero silent data loss on browser refresh.
3. **Professional Rich-Text Composer:**
   - Reusable sanitized WYSIWYG HTML editor supporting Bold, Italic, Underline, Headings/Font Size, Text/Highlight Color, Bullet & Numbered Lists, Hyperlinks, Tables, and Inline Image insertion (`Attach Data URL` / MIME `multipart/related`).
   - Multiple **Email Signatures** per account (`Default` for new mail vs `Reply` signature) auto-inserted & switchable inside Composer.
   - **Recipient Autocomplete** combining Organization Employees (`GET /api/calendar/eligible-recipients`), CRM Contacts (`GET /crm/contacts`), Customers, and Personal Mail Contacts.
   - **Minimize / Maximize / Pop-out** non-blocking Composer dock + **Discard confirmation**.
   - **Undo Send** (configurable 5s / 10s / 15s grace delay timer toast using queued job before dispatch!) and **Schedule Send** (`scheduledAt` picker processed by worker/cron).
4. **Folders, Color Labels & Filter Rules:**
   - Folder CRUD (`Create`, `Rename`, `Delete`, `Move Messages`) syncing with provider folders (Graph `mailFolders` / IMAP `CREATE`/`RENAME`/`DELETE`).
   - User-defined **Color Labels** (`UserEmailLabel` + multi-label `UserEmailMessageLabel`), bulk apply/remove, and sidebar label filtering.
   - **Automated Mail Rules Engine (`UserEmailRule`):** Conditions (`from`, `to`, `subject`, `contains`, `notContains`, `hasAttachment`, `minSize`, `maxSize`) -> Actions (`moveFolder`, `applyLabel`, `markRead`, `star`, `markImportant`, `archive`, `delete`) evaluated idempotently on incoming sync.
5. **Advanced Search Operators & Productivity:**
   - Parse structured operators: `from:`, `to:`, `subject:`, `has:attachment`, `is:unread`, `is:starred`, `is:important`, `label:`, `after:`, `before:`, `filename:`.
   - **Snooze** (`snoozedUntil` wakes message back into `INBOX` automatically via worker/sync), **Mail Templates** (reusable quick-insert snippets), **Out-of-Office / Auto-Reply** settings per account, **Personal Contact Directory & Groups**, **Block Sender** (`UserEmailBlockedSender`), **Mute Conversation**, and **Priority Inbox** (`Primary` / `Updates` / `Promotions` categorization matching the UI tabs).
6. **Background Synchronization & Reliability:**
   - Add background Mail Sync Scheduler (non-serverless cron / manual trigger endpoint `/api/user/email-accounts/sync-all`) with per-account sync locking (preventing concurrent delta conflicts), exponential backoff retry on transient errors, and POP3 `UIDL` tracking.
   - Stale `/apps/email` copy cleanup in `user-email-accounts-settings.tsx` and dynamic portal breadcrumbs on `/email` & `/settings/email-accounts`.

---

### P2 — MasterHRMS Business Integrations, AI Email Assistant & UI Reanimation
1. **Cross-Module Actions in Reader & Utility Rail:**
   - **Convert Email -> Task / To-Do** (`POST /api/todos`, prefilling title, due date, priority, description, storing link in `UserEmailEntityLink`).
   - **Convert Email -> Project Task** (`GET /api/projects/workspace` + `POST /api/projects/:id/tasks`, gated by `projects` module & `project.tasks.create`).
   - **Convert Email -> CRM Lead / Contact** (`POST /api/crm/leads` / `POST /api/crm/contacts`, gated by `crm` core module & `crm.leads.create`).
   - **Convert Email -> Calendar Event / Meeting** (`POST /api/calendar/events`, plus `.ics` invite detection in attachments/headers!).
   - **Linked Records Chips:** Show linked Tasks, Leads, Projects, and Meetings directly inside the email reader header.
2. **Real AI Email Assistant (`requireAddon("ai-assistant")`):**
   - Backend `MailAiService` calling `TenantAiGatewayService.resolveRuntimeCredentials(tenantId)` (real OpenAI / Anthropic / Gemini APIs with PII redaction + budget tracking, failing closed cleanly with actionable configuration/entitlement message if unavailable):
     - Summarize email / conversation thread.
     - Generate smart reply (Tone: Professional / Friendly / Concise) — **never sends automatically; inserts into Composer only after user clicks Insert**.
     - Rewrite / Improve grammar.
     - Translate message.
     - Extract action items, dates & deadlines (with 1-click **"Create Task / Event"** buttons!).
     - Categorize intent (`Primary`, `Updates`, `Promotions`, `HR`, `Sales`).
3. **UI/UX Redesign (`/reanimate` Reference `media_1797398977016_83a6a6fe.jpg`):**
   - Left Rail: Primary purple `+ Compose` button, `Accounts` list with verified green check & `+ Add Account`, `Mailboxes` (`Inbox`, `Starred`, `Snoozed`, `Sent`, `Drafts`, `Archive`, `Spam`, `Trash`), `Folders & Labels` with `+` create actions, and storage/sync bar.
   - Middle Column: Category tabs (`Primary`, `Updates`, `Promotions` + quick filter chips), bulk checkbox bar, sort/filter controls, rich message cards with sender avatar/initials, unread indicator, star toggle, attachment icon, label chips, and pagination footer.
   - Right Reader + MasterHRMS Utility Strip: Full top icon toolbar, subject + label/project badges, expandable sender/recipient header, sanitized HTML + Print + Original Headers + Attachments (`Download All` + `Preview` + `Download`), prominent bottom Reply / Reply All / Forward / More action bar, and collapsible right utility panel for **AI Assistant**, **Convert to Task/CRM/Project/Calendar**, **Templates**, and **Contacts**.
   - Dark mode, Light mode, responsive mobile drawer/views, keyboard navigation (`j/k` or arrows, `r` reply, `e` archive, `#` trash), and zero console errors verified via Chrome DevTools & Playwright.
