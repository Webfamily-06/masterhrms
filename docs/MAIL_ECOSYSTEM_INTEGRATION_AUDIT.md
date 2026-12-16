# MasterHRMS Mail Module Ecosystem Integration Audit

**Audit Date:** December 16, 2026  
**Scope:** Complete forensic integration audit and correction of MasterHRMS Mail with To-Do / Tasks, Projects, Calendar / Meetings, CRM (Leads, Contacts, Deals), Email Signatures, AI Removal, Role Permissions, and Two-Way Entity Linking.

---

## 1. Executive Summary & Root Causes Identified

Prior to this audit, the Mail utility panel and backend Mail feature layer had six critical integration disconnects against the real MasterHRMS ecosystem:

1. **Mail-Specific AI Present Inside Mail Workspace**  
   Mail exposed `MailAiService`, `POST /api/user/email-accounts/:id/ai/assist`, `AI Assistant` header & sidebar buttons, and `AI Write` inside Compose despite explicit business requirements prohibiting AI inside the Mail module.
2. **Projects Dropdown Empty (`[]`) + Role & Membership Gaps**  
   `CMS/src/components/email/mail-utility-panel.tsx` read `res?.projects` from `GET /api/projects/workspace`, whereas `projects-workspace.routes.ts` returns `{ favorites, allProjects, companyStuff, archivedProjects, deletedProjects }`. Additionally:
   - `isAdminUser()` omitted `project_admin`, `project_manager`, and `permissionScopes.projects === "tenant"`.
   - `GET /api/projects/workspace` omitted `ProjectTask.assignedTo` checks when evaluating non-admin task assignments.
   - `GET /api/projects` did not filter out non-assigned projects for non-admin callers.
   - `/projects` deep links lacked `?taskId=` drawer auto-opening support.
3. **To-Do Response & Portal Deep-Link Mismatch**  
   `POST /api/todos` returns `{ success: true, data: { id } }`, while Mail looked for `res.todo.id || res.id` and linked to `/todo` (404) instead of `/me/todo?taskId=...`, `/hr/todo?taskId=...`, or `/tenant/todo?taskId=...`. Native `/api/todos/assignees` and `/api/todos/categories` were unused.
4. **CRM Payload, Pipeline, URL, and Duplicate Gaps**  
   `POST /api/crm/leads` requires `title` and `contactName`, and canonical CRM pages live at `/leads`, `/contacts`, and `/deals` (not `/crm/leads` or `/crm/contacts`). There was no Deal creation flow, no `GET /api/crm/pipelines` consumption, and no duplicate email detection.
5. **Calendar & `.ics` VEVENT Invite Gaps**  
   `detectCalendarInviteInEmail` only inspected subject/text regexes and attachment filenames without unfolding/parsing RFC 5545 `BEGIN:VEVENT` properties (`DTSTART`, `DTEND`, `LOCATION`, `ORGANIZER`, `UID`, `METHOD`, `ATTENDEE`). `POST /api/calendar/events` did not persist `sourceModule`, `sourceId`, and `sourceUrl`, and Mail did not consume `/api/calendar/eligible-recipients`, `/api/calendar/categories`, or `/api/calendar/events/:id/rsvp`.
6. **Email Signatures & Linked Record Hydration**  
   No provider signature discovery endpoint existed (`Gmail sendAs` / `Zoho /api/accounts/signature`), Compose signature stripping used a non-greedy `</div>` regex fragile on nested `<div>` tags, and `UserEmailEntityLink` returned static labels without live status/assignee hydration or duplicate link prevention.

---

## 2. Remediated Architecture Map

| Domain | Backend Implementation | Frontend Implementation | Status |
| :--- | :--- | :--- | :--- |
| **Mail AI Removal** | Deleted `server/src/services/email/mail-ai.service.ts`; removed `POST /:id/ai/assist` from `user-email-features.routes.ts`; preserved `TenantAiGatewayService` & global AI Center | Updated `mailbox-client.tsx`, `mail-compose-modal.tsx`, `CMS/src/app/(workspace)/email/page.tsx`, rebuilt `mail-utility-panel.tsx` | **PASS** |
| **To-Do Integration** | `todos.routes.ts` (`/api/todos`, `/api/todos/assignees`, `/api/todos/categories`); updated `sourceUrl` at `todos.routes.ts#L826` to include `&taskId=` | `mail-utility-panel.tsx` To-Do tab loads real assignees & categories, creates via `POST /todos`, links `res.data.id`, prevents duplicates, deep-links to portal `/todo?taskId=` | **PASS** |
| **Projects Integration** | Fixed `isAdminUser`, `assignedTo` visibility, `POST /:id/tasks` `assigneeId` normalization in `projects-workspace.routes.ts`; added non-admin project filter in `projects.routes.ts` | Unwrapped `{ favorites, allProjects, companyStuff }` in `mail-utility-panel.tsx`; added `initialTaskId` drawer deep link in `projects-addon-workspace.tsx` & `tasks-tab.tsx` | **PASS** |
| **Calendar & ICS** | Added RFC 5545 `parseIcsEvent` in `mail-rules-and-search.service.ts`; extracted `.ics` buffers in `user-email-accounts.routes.ts`; persisted `sourceModule/Id/Url` in `calendar.routes.ts` | Calendar tab loads `/calendar/eligible-recipients` & `/calendar/categories`, prefills `.ics` data, posts `POST /calendar/events`, triggers `POST /calendar/events/:id/rsvp` | **PASS** |
| **CRM Integration** | Added `GET /api/crm/check-duplicate?email=` with per-entity permission scoping in `crm.routes.ts`; reused `POST /leads`, `/contacts`, `/deals`, `GET /pipelines` | CRM tab runs duplicate email check (`Link Existing`), creates Leads/Contacts/Deals, enforces `hasPermission('crm.*')` gating, links to `/leads`, `/contacts`, `/deals` | **PASS** |
| **Provider Signatures** | Added Google `gmail.settings.basic` scope & `MailOAuthService.fetchProviderSignatures` (`mail-oauth.service.ts`); added `GET /:id/provider-signatures` & `POST /:id/signatures/import-provider` (`user-email-features.routes.ts`) | Added Provider Signature Sync UI in `mail-organization-dialogs.tsx`; hardened DOM-safe signature stripping & duplicate check in `mail-compose-modal.tsx` | **PASS** |
| **Entity Links & Sync** | Added `hydrateEntityLinksForCaller`, duplicate link guard, and `GET /api/user/email-accounts/entity-links` in `user-email-features.routes.ts` | Rendered live hydrated `Linked:` badges in `mailbox-client.tsx`, live `Links` tab in `mail-utility-panel.tsx`, and `?accountId=&messageUid=` deep-link restore | **PASS** |

---

## 3. Compliance Matrix (MasterHRMS Audit Checklist)

| Requirement | Result | Evidence / Notes |
| :--- | :---: | :--- |
| Remove all Mail-specific AI UI, routes, and `MailAiService` | **PASS** | Verified zero `MailAiService`, `ai/assist`, `Sparkles`, or `AI` button references across Mail files (`Select-String` returned only 2 internal JSX comments) |
| Preserve Global AI Center & `TenantAiGatewayService` | **PASS** | Untouched; verified global AI services unaffected and `typecheck:server` exits 0 |
| Convert Email to To-Do using native `/api/todos` & `/api/todos/assignees` | **PASS** | Verified live `/api/todos/assignees` and `/api/todos/categories` in Chrome DevTools as Employee (`200 OK`) |
| Prevent duplicate To-Do & Entity Link creation | **PASS** | Backend `POST /:id/messages/:uid/links` checks existing row; UI disables duplicate To-Do/Event submission |
| Authorized Project list (`favorites`, `allProjects`, `companyStuff`) & task assignment | **PASS** | Fixed response unwrapping, `isAdminUser`, `assignedTo` check; verified `Hospital Administration System (in_progress)` live in Chrome DevTools |
| Project Task `?taskId=` deep-link opens `TaskDetailDrawer` | **PASS** | Implemented in `projects-addon-workspace.tsx` & `tasks-tab.tsx` (`initialTaskId`) |
| Calendar Event creation using `/calendar/eligible-recipients`, `/calendar/categories`, & RSVP | **PASS** | Verified `/api/calendar/eligible-recipients` (`200 OK`) & `/api/calendar/categories` (`200 OK`) live in Chrome DevTools |
| Real RFC 5545 `.ics` VEVENT extraction | **PASS** | Verified with Vitest folded-line `VEVENT` test (`mail-module-features.test.ts`, 9/9 passed) |
| CRM Lead / Contact / Deal creation with duplicate check & permission gating | **PASS** | Employee CRM restriction verified live (`CRM Access Restricted` UI + backend permission checks); CRM pipelines & duplicate endpoint verified |
| Provider Signature sync where supported & honest fallback where unsupported | **PASS** | Tested live in Chrome DevTools (`MICROSOFT • Manual Fallback Required` with exact Graph API limitation); Gmail/Zoho/IMAP tested via Vitest |
| Two-way Mail <-> Module deep linking (`/email?accountId=&messageUid=`) | **PASS** | Backend `/entity-links` endpoint & hydrated URLs implemented; `mailbox-client.tsx` parses URL query params |
