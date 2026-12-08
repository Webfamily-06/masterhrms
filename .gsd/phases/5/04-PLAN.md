---
phase: 5
plan: 4
wave: 2
depends_on: ["01", "02"]
files_modified:
  - CMS/src/app/(workspace)/sms-gateway/page.tsx
  - CMS/src/app/(workspace)/knowledge-base/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "/sms-gateway is upgraded to AGENTS.md Root Theme preserving legacy MSG91/Fast2SMS config & test-send while adding all 21 Omnichannel Providers (11 SMS + 10 Chat/Social/Helpdesk), Failover & Bulk Dispatch simulator, and Unified Omnichannel Conversation Inbox with ticket escalation"
    - "/knowledge-base is upgraded to AGENTS.md Root Theme fixing the double /api prefix bug while delivering Versioned Knowledge Base Articles (create/edit, revision history & one-click rollback, helpfulness voting), 4-Provider Cloud Storage OAuth Vault (Google Drive, OneDrive, Dropbox, Box), and Expiring Password-Protected File Share Links"
    - "Both pages strictly obey AGENTS.md (max-w-7xl mx-auto, PageHeader, StatCard, @/components/ui/*, Lucide icons, ZERO raw emojis, safe res?.data || res || {} unwraps) and Modern Web Guidance (tabIndex={0} tables, overscroll-contain dialogs, single-row accessible tabs, password reveal toggles)"
  artifacts:
    - "CMS/src/app/(workspace)/sms-gateway/page.tsx renders Omnichannel Broker (21 providers), Failover/Bulk Dispatch, Unified Inbox, and legacy SMS Direct tab"
    - "CMS/src/app/(workspace)/knowledge-base/page.tsx renders Knowledge Base & Revisions, Cloud Storage OAuth Vault (4 drives), and Expiring Secure File Shares"
  key_links:
    - "sms-gateway/page.tsx consumes /sms-gateway/omnichannel/*, /sms-gateway/inbox/*, and preserves /sms-gateway/config and /sms-gateway/test-send"
    - "knowledge-base/page.tsx consumes /knowledge-base/articles* (including revisions/rollback/vote) and /tenant/storage/cloud-drives* and /tenant/storage/shares*"
---

# Plan 5.4: Omnichannel Messaging & Unified Inbox UI (`/sms-gateway`) + Versioned Knowledge Base & Cloud Drive OAuth Vault UI (`/knowledge-base`)

<objective>
Upgrade `/sms-gateway` into the full **Omnichannel Messaging Broker & Unified Inbox** covering all 21 adapters (11 SMS + 10 Chat/Social/Helpdesk) and upgrade `/knowledge-base` into the full **Content, Versioned Knowledge Base & 4-Provider Cloud Drive OAuth Vault + Expiring Shares** console strictly following `AGENTS.md` Root Theme and Modern Web Guidance.

Purpose: Give HR, Support, and Operations teams one unified console for multi-provider messaging/failover/inbox triage and one unified console for versioned SOP documentation, cloud drive OAuth connections, and expiring password-protected file sharing.
Output: Upgraded `sms-gateway/page.tsx` and `knowledge-base/page.tsx`, both passing `npm run cms:typecheck` and `AGENTS.md` / 0-emoji audit.
</objective>

<context>
Load for context:
- AGENTS.md
- .agents/skills/modern-web-guidance/SKILL.md
- CMS/src/app/(workspace)/sms-gateway/page.tsx
- CMS/src/app/(workspace)/knowledge-base/page.tsx
- server/src/modules/sms-gateway/sms-gateway.routes.ts
- server/src/routes/tenant-storage.routes.ts
- server/src/routes/knowledge-base.routes.ts
</context>

<tasks>

<task type="auto">
  <name>Upgrade /sms-gateway to Omnichannel Messaging Broker (21 Providers), Failover/Bulk Dispatch & Unified Inbox</name>
  <files>CMS/src/app/(workspace)/sms-gateway/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/sms-gateway/page.tsx` and `server/src/modules/sms-gateway/sms-gateway.routes.ts` completely, then upgrade `/sms-gateway`:
    1. Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">` with `<PageHeader>`, 4 `<StatCard>` KPIs (Total Channels 21, Configured Active Rails, Open Inbox Threads, Recent Dispatches), and single-row horizontally scrollable 4-tab `TabsList` (`flex-nowrap overflow-x-auto`, non-color-only active bottom border):
       - **`All 21 Channels`** (default): consumes `GET /sms-gateway/omnichannel/providers` with category filter pills (`All (21)`, `SMS Gateways (11)`, `Chat & Social (8)`, `Email & Helpdesk (2)`), live `<search>` box, and dynamic `Configure Channel` Radix `<Dialog>` (`overscroll-contain`) rendering exact `requiredFields`/`secretFields` with masked password inputs + accessible `<button type="button" aria-pressed>` reveal toggles, SSRF-safe HTTPS URL notice for custom endpoints, priority & sandbox switches submitting to `PUT /sms-gateway/omnichannel/providers/:providerKey`.
       - **`Unified Inbox`**: consumes `GET /sms-gateway/inbox/conversations` showing multi-channel threads, SLA badges, status filter, `Simulate Inbound` dialog (`POST /sms-gateway/inbox/inbound`), thread reply composer (`POST /sms-gateway/inbox/conversations/:id/reply`), status update (`PATCH /sms-gateway/inbox/conversations/:id`), and one-click `Escalate to Ticket` (`POST /sms-gateway/inbox/conversations/:id/escalate`).
       - **`Dispatch & Failover`**: single message dispatch (`POST /sms-gateway/omnichannel/dispatch` with primary + fallback provider selector, template variables, and simulate-failover test toggle), bulk campaign dispatch (`POST /sms-gateway/omnichannel/bulk-dispatch`), and delivery logs inside a `tabIndex={0}` `role="region"` table (`GET /sms-gateway/omnichannel/logs`).
       - **`Legacy SMS Direct`**: preserves 100% of existing `/sms-gateway/config` (MSG91 / Fast2SMS) and `/sms-gateway/test-send` flow.
    2. Use ONLY `@/components/ui/*` primitives, Lucide icons, ZERO raw emojis, safe `res?.data || res || {}` unwraps.
    AVOID: Breaking legacy `/sms-gateway/config` or `/sms-gateway/test-send` behavior.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/sms-gateway compiles cleanly with all 4 tabs, 21 dynamic providers, unified inbox, and 0 raw emojis.</done>
</task>

<task type="auto">
  <name>Upgrade /knowledge-base to Versioned Knowledge Base, 4-Provider Cloud Drive OAuth Vault & Expiring Secure File Shares</name>
  <files>CMS/src/app/(workspace)/knowledge-base/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/knowledge-base/page.tsx`, `server/src/routes/knowledge-base.routes.ts`, and `server/src/routes/tenant-storage.routes.ts` completely, then upgrade `/knowledge-base`:
    1. Fix the legacy double `/api` prefix bug (`api.get('/knowledge-base/articles')` instead of `'/api/knowledge-base/articles'`).
    2. Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">` with `<PageHeader>`, 4 `<StatCard>` KPIs (Published SOP Articles, Connected Cloud Drives, Active Expiring Shares, Indexed Cloud Files), and single-row horizontally scrollable 3-tab `TabsList`:
       - **`Knowledge Base & Revisions`** (default): search/filter articles (`GET /knowledge-base/articles`), Create/Edit Article dialog (`POST /knowledge-base/articles`, `PUT /knowledge-base/articles/:id`), Article Reader & **Revision History Drawer/Dialog** (`GET /knowledge-base/articles/:id/revisions`, one-click `Rollback` calling `POST /knowledge-base/articles/:id/revisions/:revisionId/rollback`), and Helpful / Not Helpful voting buttons (`POST /knowledge-base/articles/:id/vote`).
       - **`Cloud Storage OAuth Vault (4 Drives)`**: consumes `GET /tenant/storage/cloud-drives` (`Google Drive`, `OneDrive`, `Dropbox`, `Box`) with dynamic `Configure OAuth` dialog (`PUT /tenant/storage/cloud-drives/:providerKey`, masked Vault secrets + reveal toggle + SSRF-safe custom endpoint notice), `Preview PKCE S256 Auth` action (`POST /tenant/storage/cloud-drives/:providerKey/oauth-start`), and indexed cloud files table (`GET /tenant/storage/cloud-drives/files`, `POST /tenant/storage/cloud-drives/:providerKey/files`) inside `tabIndex={0}` `role="region"`.
       - **`Expiring File Shares`**: consumes `GET /tenant/storage/shares` inside `tabIndex={0}` table, `Create Expiring Share` dialog (`POST /tenant/storage/shares` with optional password, `maxDownloads`, `expiresInHours`), one-time Share Link modal displaying raw share token ONCE with Copy button (cleared immediately on close), and destructive `Revoke Share` confirmation (`autoFocus` on Cancel button, calling `POST /tenant/storage/shares/:shareId/revoke`).
    3. Use ONLY `@/components/ui/*` primitives, Lucide icons, ZERO raw emojis, `overscroll-contain` on every dialog, safe `res?.data || res || {}` unwraps.
    AVOID: Caching raw share tokens after closing the one-time share dialog or rendering unsanitized HTML via `dangerouslySetInnerHTML`.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/knowledge-base compiles cleanly with KB revisions/voting, 4-provider Cloud Drive OAuth Vault, Expiring Shares, and 0 raw emojis.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run cms:typecheck` exits 0
- [ ] Both `sms-gateway/page.tsx` and `knowledge-base/page.tsx` pass `AGENTS.md` Root Theme, Modern Web Guidance, and 0-emoji audit
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
