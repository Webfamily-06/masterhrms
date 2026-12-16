# MasterHRMS — Mail Module Architecture Specification

## 1. High-Level Topology

```
┌────────────────────────────────────────────────────────────────────────────┐
│ CMS Next.js 16 Client (/email & /settings/email-accounts)                  │
│  ├─ 3-Pane Reanimated Webmail Shell (Accounts, Mailboxes, Folders, Labels) │
│  ├─ Thread & Conversation Reader (EmailHtmlFrame sandbox + Attachments)    │
│  ├─ Rich WYSIWYG Composer (Signatures, Autocomplete, Undo/Schedule Send)   │
│  └─ MasterHRMS Utility Rail (AI Assistant, Tasks, CRM, Projects, Calendar) │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ HTTPS + Bearer JWT + Tenant Host
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Express API Gateway (server/src/routes/user-email-accounts.routes.ts)      │
│  ├─ Auth & Context: requireAuth -> resolveTenantContext -> ownership check │
│  ├─ Entitlements: Free (IMAP, POP3, SMTP, Gmail) vs Pro Addon Gates        │
│  ├─ AI Gate: requireAddon("ai-assistant") + PII redaction + budget check   │
│  └─ Cross-Module Gates: crm.leads.create, project.tasks.create, etc.       │
└───────┬──────────────────────────┬──────────────────────────┬──────────────┘
        │                          │                          │
        ▼                          ▼                          ▼
┌───────────────────┐    ┌──────────────────┐     ┌──────────────────────────┐
│ Provider Adapters │    │ PostgreSQL Cache │     │ Background Schedulers    │
│ ├─ Microsoft Graph│    │ & Productivity   │     │ ├─ EmailOutboxService    │
│ ├─ Zoho REST OAuth│    │ ├─ UserEmail*    │     │ ├─ MailSyncWorker        │
│ ├─ Google XOAUTH2 │    │ ├─ Labels/Rules  │     │ ├─ ScheduledSendSweep    │
│ ├─ Yahoo XOAUTH2  │    │ ├─ Signatures    │     │ └─ SnoozeWakeupSweep     │
│ └─ IMAP/POP3/SMTP │    │ └─ EntityLinks   │     └──────────────────────────┘
└───────────────────┘    └──────────────────┘
```

---

## 2. Database Model Design (Additive Multi-Tenant Schema)

- **`UserEmailAccount`**: Encrypted credentials/OAuth blobs (`AES-256-GCM` keyed per server `EMAIL_CRYPTO_SECRET`), `avatarUrl`, `storageUsedBytes`, `storageQuotaBytes`, Out-of-Office settings (`oooEnabled`, `oooSubject`, `oooBody`, `oooStartAt`, `oooEndAt`), `undoSendSeconds`, `syncIntervalMinutes`, `blockedSendersJson`, `mutedThreadsJson`.
- **`UserEmailFolder`**: Provider `remoteFolderId`, canonical `folderKey`, `unreadCount`, `totalCount`, `remoteTotalCount`, `oldestSyncedUid`, `nextPageToken`, `deltaLink`.
- **`UserEmailMessage`**: Normalized headers (`externalMessageId`, `internetMessageId`, `conversationId`, `subject`, `fromFormatted`, `toRecipients`, `ccRecipients`, `bccRecipients`), state flags (`isRead`, `isStarred`, `isImportant`, `isDraft`, `isDeleted`, `category`), snooze metadata (`snoozedUntil`, `preSnoozeFolderKey`), `labelsJson`, `attachmentsJson`, `rawHeadersText`.
- **`UserEmailLabel`**: Per-user/account color labels (`name`, `color`).
- **`UserEmailRule`**: Automated inbox rules (`conditions`, `actions`, `priority`, `isActive`, `matchCount`).
- **`UserEmailSignature`**: Multi-signature support per account (`isDefaultNew`, `isDefaultReply`, `htmlBody`).
- **`UserEmailTemplate`**: Reusable personal quick-insert templates (`name`, `category`, `subject`, `htmlBody`).
- **`UserEmailContact`**: Personal contacts & groups supplementing Org Employees and CRM Contacts/Customers in recipient autocomplete.
- **`UserEmailScheduledSend`**: Unified queue for **Schedule Send** and **Undo Send** grace windows (`UNDO_GRACE` | `SCHEDULED`, `scheduledFor`, `payloadJson`).
- **`UserEmailEntityLink`**: Stores explicit bidirectional links between emails/threads and MasterHRMS records (`TODO`, `CRM_LEAD`, `CRM_CONTACT`, `PROJECT_TASK`, `CALENDAR_EVENT`).

---

## 3. Protocol Synchronization & Concurrency Guard

1. **In-Flight Account Lock:** Prevents concurrent delta/IMAP sync storms per `accountId`.
2. **Microsoft Graph (`MICROSOFT_GRAPH`):**
   - Validates audience (`00000003-0000-0000-c000-000000000000`), required `Mail.Read` / `Mail.Send` scopes, and blocks `#EXT#` consumer/guest UPN false-positives.
   - Single-flight token refresh on expiry/401; rotates encrypted tokens atomically.
   - Incremental delta sync via `deltaLink` + bounded older backfill via `nextPageToken` (`maxSyncPages`).
3. **IMAP / POP3 / Google XOAUTH2 / Yahoo XOAUTH2:**
   - Sequence-window reverse pagination (`[total - page*limit + 1 : total - (page-1)*limit]`) for 200k+ mailboxes.
   - Binary-safe literal extraction + `mailparser` (`simpleParser`) MIME & `cid:` decoding.
   - Rule & category (`primary` / `updates` / `promotions`) classification applied deterministically on newly ingested messages.
4. **Background Workers (Guarded from Vercel Serverless):**
   - `EmailOutboxService.startWorker()` sweeps transactional `OutboxEvent` rows (`entityType = "EMAIL"`).
   - `MailBackgroundWorker` sweeps due `UserEmailScheduledSend` (`UNDO_GRACE` & `SCHEDULED`), expired `snoozedUntil` items (restoring back to `preSnoozeFolderKey` / `INBOX`), and periodic inbox delta syncs.

---

## 4. Security & Multi-Tenant Isolation

- Every Mail endpoint scopes Prisma queries strictly by `{ id, userId, tenantId }`.
- Outbound SMTP hosts validated against SSRF private IP/metadata ranges (`validateHostForSsrf`).
- HTML emails sanitized via `DOMParser` (`script`, `iframe`, `object`, `embed`, `on*`, `javascript:` stripped) and rendered inside sandboxed `<iframe sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox">`.
- Inline attachment rendering restricted exclusively to safe bitmap/PDF MIME types with `X-Content-Type-Options: nosniff`.
- AI Email Assistant checks `requireAddon("ai-assistant")`, enforces monthly tenant token budget, redacts PII before LLM dispatch, and never auto-sends emails.
