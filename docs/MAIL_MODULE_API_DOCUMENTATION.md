# MasterHRMS Mail Module API Documentation

Base Prefix: `/api/user/email-accounts`  
Middleware Chain: `requireAuth` -> `resolveTenantContext` -> Account Ownership (`userId`, `tenantId`) -> Provider Add-on Entitlement (`checkTenantEntitlement`)

All routes strictly enforce tenant isolation and user ownership. Credentials (`incomingPassCipher`, `smtpPassCipher`, OAuth refresh tokens) are encrypted at rest via AES-256-GCM and never returned in API responses.

---

## 1. Account & Connection Endpoints

| Method | Path | Auth & Entitlement | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Authenticated User | List user email accounts in the current tenant (secrets stripped, `isOAuth`, `oauthProvider`, `status` included). |
| `GET` | `/providers` | Authenticated User | Return 10 mail providers in canonical order (`IMAP`, `POP3`, `Gmail`, `Outlook`, `Zoho`, `GoDaddy`, `Hostinger`, `Titan`, `Yahoo`, `iCloud`) with Free vs Pro addon unlock flags. |
| `POST` | `/oauth/:provider/authorize` | User + Addon (Pro providers) | Generate OAuth 2.0 authorization URL (`google`, `microsoft`, `zoho`, `yahoo`) with signed state token. |
| `GET` | `/:id` | Owner | Fetch single sanitized email account record. |
| `POST` | `/` | User + Addon (Pro providers) | Create manual IMAP/POP3/SMTP email account (enforces SSRF protection and blocks unlisted manual bypass of listed Pro providers). |
| `POST` | `/:id/test-incoming` | Owner + Addon | Live incoming IMAP/POP3/Graph/Zoho verification; updates account `status`. |
| `POST` | `/:id/test-outgoing` | Owner + Addon | Live SMTP/Graph/Zoho send permission verification. |
| `POST` | `/:id/disconnect` | Owner | Revoke upstream OAuth tokens (where supported), delete encrypted secrets & cache records. |

---

## 2. Mailbox Folders & Message Sync

| Method | Path | Auth & Entitlement | Description |
| --- | --- | --- | --- |
| `GET` | `/:id/summary` | Owner + Addon | Return folder unread counts (`INBOX`, `Spam`, `Trash`, `Snoozed`), inbox category counts (`primary`, `updates`, `promotions`), `starredCount`, `importantCount`, `draftCount`, labels, and storage quota bytes. |
| `GET` | `/:id/folders` | Owner + Addon | List cached or upstream remote folders (`?sync=1` refreshes Graph/remote folders). |
| `POST` | `/:id/folders` | Owner + Addon | Create custom folder on upstream provider (Microsoft Graph, Zoho Mail API, or IMAP `CREATE`) and update `UserEmailFolder`. |
| `PATCH` | `/:id/folders/:folderId` | Owner + Addon | Rename custom folder upstream and in local DB cache. |
| `DELETE` | `/:id/folders/:folderId` | Owner + Addon | Delete custom folder upstream and remove from local DB cache. |
| `GET` | `/:id/messages` | Owner + Addon | Paginated messages (`folder`, `page`, `limit`, `q`, `filter`, `category`, `label`, `fullResync`). Supports virtual views (`Starred`, `Important`, `Unread`, `All`, `Snoozed`) and Gmail/Outlook search operators (`from:`, `to:`, `subject:`, `has:attachment`, `is:unread`, `is:starred`, `is:important`, `label:`, `after:`, `before:`, `filename:`). |
| `POST` | `/:id/sync` | Owner + Addon | Trigger `incremental` or `older` batch sync into `UserEmailMessage` cache. |
| `POST` | `/sync-all` | Authenticated User | Trigger incremental sync across current user's `CONNECTED` accounts in the active tenant. |

---

## 3. Message Reader, Threading, Attachments & Bulk Actions

| Method | Path | Auth & Entitlement | Description |
| --- | --- | --- | --- |
| `GET` | `/:id/messages/:uid` | Owner + Addon | Fetch full message detail (sanitized HTML/text, RFC headers `rawHeadersText`, `internetMessageId`, attachment metadata, and detected `calendarInvite`). |
| `GET` | `/:id/messages/:uid/thread` | Owner + Addon | Return chronological conversation thread messages matching `conversationId` / normalized subject. |
| `GET` | `/:id/messages/:uid/attachments/:attachmentId` | Owner + Addon | Download or inline-preview (`?inline=1`) an attachment with `X-Content-Type-Options: nosniff`. |
| `GET` | `/:id/messages/:uid/attachments-zip` | Owner + Addon | Stream a generated `.zip` archive of all message attachments via `archiver`. |
| `POST` | `/:id/messages/bulk` | Owner + Addon | Perform batch/single actions (`mark_read`, `mark_unread`, `star`, `unstar`, `mark_important`, `unmark_important`, `trash`, `delete`, `restore`, `archive`, `report_spam`, `not_spam`, `apply_label`, `remove_label`, `snooze`, `move`). |
| `POST` | `/:id/messages/:uid/snooze` | Owner + Addon | Snooze email until future ISO timestamp `snoozedUntil` or wake immediately (`action: "unsnooze"`). |
| `POST` | `/:id/messages/:uid/mute` | Owner + Addon | Mute conversation thread in `mutedThreadsJson` and archive. |
| `POST` | `/:id/messages/:uid/block-sender` | Owner + Addon | Add or remove sender email in `blockedSendersJson` and move to `Spam` when blocked. |

---

## 4. Composer, Drafts, Undo Send & Scheduled Send

| Method | Path | Auth & Entitlement | Description |
| --- | --- | --- | --- |
| `POST` | `/:id/send` | Owner + Addon | Immediate send via Graph, Zoho API, or Nodemailer (`xMailer: false`, DKIM/DMARC alignment, multipart up to 5 files / 20 MB, optional `icalEvent`). |
| `GET` | `/:id/drafts` | Owner + Addon | List database-persisted drafts (`isDraft = true`) for account. |
| `POST` | `/:id/drafts` | Owner + Addon | Upsert autosaved draft (`draftId`, `to`, `cc`, `subject`, `bodyText`, `bodyHtml`, `inReplyTo`). |
| `DELETE` | `/:id/drafts/:draftId` | Owner + Addon | Discard draft (`isDeleted = true`). |
| `GET` | `/:id/scheduled-sends` | Owner + Addon | List pending, sent, and cancelled `UserEmailScheduledSend` jobs. |
| `POST` | `/:id/scheduled-sends` | Owner + Addon | Queue `undo_grace` (3–30s configurable delay) or `scheduled` future dispatch executed by `MailBackgroundWorker`. |
| `POST` | `/:id/scheduled-sends/:jobId/cancel` | Owner + Addon | Atomically cancel `PENDING` scheduled or undo-grace job before delivery (`status = CANCELLED`). |

---

## 5. Organization, Contacts, Rules, Preferences & Workspace Integration

| Method | Path | Auth & Entitlement | Description |
| --- | --- | --- | --- |
| `GET/POST/PATCH/DELETE` | `/labels`, `/labels/:labelId` | User | Manage color-coded custom email labels (`UserEmailLabel`). |
| `GET/POST/PATCH/DELETE` | `/templates`, `/templates/:templateId` | User | Manage personal reusable HTML email templates (`UserEmailTemplate`). |
| `GET/POST/PATCH/DELETE` | `/contacts`, `/contacts/:contactId` | User | Manage personal email contacts and groups (`UserEmailContact`). |
| `GET` | `/autocomplete-recipients?q=` | User | Cross-module recipient search merging `UserEmailContact`, active `Employee`, `CrmContact`, and `Customer` emails in the tenant. |
| `GET/POST/PATCH/DELETE` | `/:id/rules`, `/:id/rules/:ruleId` | Owner + Addon | Manage automated inbox filter rules (`conditions`, `actions`, `priority`, `isActive`). |
| `POST` | `/:id/rules/apply-existing` | Owner + Addon | Execute active filter rules, blocked sender checks, and muted thread checks on cached INBOX emails. |
| `GET/POST/PATCH/DELETE` | `/:id/signatures`, `/:id/signatures/:sigId` | Owner + Addon | Manage account signatures (`isDefaultNew`, `isDefaultReply`). |
| `GET/PATCH` | `/:id/preferences` | Owner + Addon | Manage Out-of-Office settings (`oooEnabled`, `oooSubject`, `oooBody`, `oooStartAt`, `oooEndAt`), `undoSendSeconds`, `syncIntervalMinutes`, `blockedSenders`, `mutedThreads`. |
| `GET/POST/DELETE` | `/:id/messages/:uid/links` | Owner + Addon | Persist bi-directional email links (`UserEmailEntityLink`) to To-Dos (`/api/todos`), Project Tasks (`/api/projects/:id/tasks`), CRM Leads (`/api/crm/leads`), CRM Contacts (`/api/crm/contacts`), and Calendar Events (`/api/calendar/events`). |
| `POST` | `/:id/ai/assist` | Owner + `requireAddon("ai-assistant")` | Execute real tenant LLM mail actions (`summarize`, `draft_reply`, `rewrite`, `translate`, `extract_actions`) via `TenantAiGatewayService` with PII redaction and budget enforcement. |
