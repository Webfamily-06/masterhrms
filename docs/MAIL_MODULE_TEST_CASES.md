# MasterHRMS Mail Module Test Cases

| Test ID | Area | Scenario | Expected Result | Automation Status |
| --- | --- | --- | --- | --- |
| TC-MAIL-01 | Deliverability | Align `From` with SMTP user when domains differ | Sets SMTP domain as `From` and preserves tenant address in `Reply-To` | Automated (`mailbox-enterprise.test.ts`) |
| TC-MAIL-02 | Deliverability | Sanitize plain email body HTML | Wraps in HTML5 document and escapes `<script>` tags | Automated (`mailbox-enterprise.test.ts`) |
| TC-MAIL-03 | MIME Parsing | Decode RFC2047 UTF-8 Base64 subject + multipart attachments | Correctly extracts subject, inline `cid:` image, PDF attachment, and `rawHeadersText` | Automated (`mailbox-enterprise.test.ts`) |
| TC-MAIL-04 | Search Engine | Parse Gmail/Outlook search operators | Parses `from:`, `to:`, `subject:`, `has:attachment`, `is:unread`, `is:starred`, `is:important`, `label:`, `after:`, `before:`, `filename:` + freeText | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-05 | Smart Inbox | Auto-classify incoming messages | Categorizes into `primary`, `updates`, and `promotions` | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-06 | Calendar Bridge | Detect meeting invites from `.ics` and Meet URLs | Sets `detected: true`, cleaned `title`, and extracted `meetingLink` | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-07 | Folder Mapping | Normalize Gmail/Outlook/Virtual folder keys | Maps `[Gmail]/Sent Mail -> Sent`, `JunkEmail -> Spam`, `DeletedItems -> Trash`, `all_mail -> All` | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-08 | AI Security | Call `MailAiService.runMailAssist` without configured tenant key | Fails closed with `AI_GATEWAY_NOT_CONFIGURED` without returning fabricated output | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-09 | Rules & Blocklist | Execute blocked senders & filter rules | Routes blocked sender to `Spam` and applies `Finance` label + `isImportant` flag | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-10 | Cache Mutations | Apply label and snooze mutations in DB cache | Updates `labelsJson` and transitions `folderKey -> Snoozed` preserving `preSnoozeFolderKey` | Automated (`mail-module-features.test.ts`) |
| TC-MAIL-11 | Microsoft Graph | Expired access token + reactive HTTP 401 retry + single-flight lock | Refreshes token once, rotates persisted secret, and retries Graph request | Automated (`microsoft-graph-mail.test.ts`) |
| TC-MAIL-12 | Microsoft Graph | Revoked refresh token (`AADSTS700082`) & `#EXT#` 401 guest error | Marks account `REAUTH_REQUIRED` without marking `CONNECTED` | Automated (`microsoft-graph-mail.test.ts`) |
| TC-MAIL-13 | OAuth Lifecycle | Complete Outlook `handleOAuthCallback` under Prisma tenant proxy | Saves account cleanly without recursion overflow | Automated (`mail-oauth.test.ts`) |
| TC-MAIL-14 | Route & RBAC | Admin guard on `/tenant/mail-templates` & Add-on entitlement gating | Restricts `/tenant/mail-templates` to Tenant/Super Admin; locks Pro Mail providers unless addon enabled | Verified in code (`WorkspaceShell.tsx`, `tenant/mail-templates/page.tsx`) + Route Validator |
| TC-MAIL-15 | Responsive UI | Verify `/email` and `/login` in Desktop & Mobile Chrome viewports | Zero JS console errors, zero dead routes, root light/dark CSS tokens respected | Live Chrome DevTools Check (post-build) |
