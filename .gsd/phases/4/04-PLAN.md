---
phase: 4
plan: 4
wave: 2
depends_on: ["01"]
files_modified:
  - server/src/services/project-connectors.service.ts
  - server/src/routes/projects-workspace.routes.ts
  - server/src/services/__tests__/project-connectors.test.ts
  - CMS/src/components/projects-addon/types.ts
  - CMS/src/components/projects-addon/projects-addon-workspace.tsx
  - CMS/src/components/projects-addon/tabs/integrations-tab.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Projects Workspace renders all 7 Diamond Tree tabs (Overview, Tasks, Discussions, Team Members, Notifications, Files, Integrations) with RBAC gating (project.notifications.view and project.integrations.view)"
    - "All 10 project external connectors (github, clickup, asana, jira, trello, microsoft_todo, wrike, slack, telegram, whatsapp) are registered with CredentialVaultService secret encryption (masked reads) and assertSafeOutboundUrl SSRF protection on custom endpoints"
    - "External issue/task sync normalizes Jira, Trello, Asana, and Microsoft To Do items into Master HRMS ProjectTask payloads idempotently by externalTaskKey so re-syncing never creates duplicate tasks"
  artifacts:
    - "server/src/services/project-connectors.service.ts exists and exports ProjectConnectorsService and PROJECT_INTEGRATION_CATALOG"
    - "server/src/routes/projects-workspace.routes.ts registers all 10 connectors and exposes Vault-backed integration config and POST /:id/integrations/:providerKey/sync"
    - "CMS/src/components/projects-addon/projects-addon-workspace.tsx wires all 7 tabs including NotificationsTab and IntegrationsTab"
    - "server/src/services/__tests__/project-connectors.test.ts passes under vitest"
  key_links:
    - "project-connectors.service.ts uses CredentialVaultService and assertSafeOutboundUrl from ./security/*"
    - "projects-addon-workspace.tsx imports and renders NotificationsTab and IntegrationsTab alongside the existing 5 tabs"
---

# Plan 4.4: 7-Tab Projects Workspace Completion & Vault-Backed External Connector Sync

<objective>
Complete the full 7-Tab Projects Workspace defined in `.gsd/phases/projects-addon/RESEARCH.md` (wiring the missing `Notifications` and `Integrations` tabs into `projects-addon-workspace.tsx`) and add WorkDo's `Trello` and `Microsoft To Do` connectors alongside Vault-encrypted credentials, SSRF-guarded custom URLs, and idempotent external task synchronization.

Purpose: Deliver 100% parity across Master HRMS's 7-Tab Projects Workspace and WorkDo's Project Management integration connectors (`Jira`, `Asana`, `Trello`, `Microsoft To Do`, `GitHub`, `ClickUp`, `Wrike`, `Slack`, `Telegram`, `WhatsApp`).
Output: `ProjectConnectorsService`, upgraded `projects-workspace.routes.ts`, complete 7-tab `projects-addon-workspace.tsx` + `integrations-tab.tsx`, and passing Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- .gsd/phases/projects-addon/RESEARCH.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/routes/projects-workspace.routes.ts
- CMS/src/components/projects-addon/types.ts
- CMS/src/components/projects-addon/projects-addon-workspace.tsx
- CMS/src/components/projects-addon/tabs/integrations-tab.tsx
- CMS/src/components/projects-addon/tabs/notifications-tab.tsx
</context>

<tasks>

<task type="auto">
  <name>Build ProjectConnectorsService (10 providers, Vault encryption, SSRF guard, idempotent task sync) and wire into projects-workspace.routes.ts</name>
  <files>server/src/services/project-connectors.service.ts, server/src/routes/projects-workspace.routes.ts, server/src/services/__tests__/project-connectors.test.ts</files>
  <action>
    1. Create `server/src/services/project-connectors.service.ts`:
       - Export `PROJECT_INTEGRATION_CATALOG` containing all 10 providers: `github`, `clickup`, `asana`, `jira`, `trello`, `microsoft_todo`, `wrike` (`category: "management"`) and `slack`, `telegram`, `whatsapp` (`category: "communications"`).
       - `saveConnectorConfig({ tenantId, projectId, providerKey, isEnabled, scopes?, baseUrl?, apiToken?, webhookSecret?, workspaceKey?, actor })`:
         - Validates `baseUrl` (e.g., self-hosted Jira/GitHub Enterprise URL) through `assertSafeOutboundUrl` when supplied (throws `SsrfGuardError` HTTP 400 on loopback/RFC-1918/IMDS).
         - Encrypts `apiToken` & `webhookSecret` using `CredentialVaultService.encryptJson` bound to `tenantId` AAD; returns masked metadata (`hasApiToken`, `maskedToken`, never plaintext).
       - `normalizeExternalTask(providerKey, rawItem)`: maps Jira (`key`, `fields.summary`, `fields.status.name`, `fields.priority.name`), Trello (`id`, `name`, `idList`, `due`), Asana (`gid`, `name`, `completed`, `due_on`), Microsoft To Do (`id`, `title`, `status`, `importance`, `dueDateTime.dateTime`), and GitHub/ClickUp/Wrike items into a canonical Master HRMS `NormalizedProjectTask` with deterministic `externalKey = "${providerKey}:${externalId}"`.
       - `syncExternalTasks({ tenantId, projectId, providerKey, items, existingExternalKeys })`: deduplicates against `existingExternalKeys` so re-running sync updates existing mappings instead of creating duplicate tasks, returning `{ providerKey, syncedCount, created, updated, skipped, lastSyncedAt }`.
    2. Update `server/src/routes/projects-workspace.routes.ts`:
       - Extend `DEFAULT_INTEGRATION_CATALOG` with `trello` and `microsoft_todo` (all 10 providers).
       - Inspect existing `GET /:id/integrations` and `PUT /:id/integrations/:providerKey` routes; enhance them to validate optional `baseUrl` via SSRF guard, encrypt optional credentials via `ProjectConnectorsService`, and return masked status without breaking existing toggle/scope behavior.
       - Add `POST /:id/integrations/:providerKey/sync` (guarded by `requirePermission("project.integrations.manage")`) delegating normalization/deduplication to `ProjectConnectorsService.syncExternalTasks` and persisting newly synced tasks cleanly.
    3. Create `server/src/services/__tests__/project-connectors.test.ts` testing:
       - All 10 catalog connectors registered (including `trello` & `microsoft_todo`).
       - Vault AES-256-GCM encryption & masked reads + cross-tenant isolation.
       - SSRF rejection on malicious `baseUrl` (`http://169.254.169.254`, `http://127.0.0.1`).
       - Jira, Trello, Asana, and Microsoft To Do payload normalization and idempotent re-sync deduplication (0 duplicate tasks on replay).
    AVOID: Breaking any existing `projects-workspace.routes.ts` endpoints (`/public/:token`, `/workspace`, `/tasks`, `/discussions`, `/members`, `/files`, `/notifications`, `/integrations`).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/project-connectors.test.ts && npm run typecheck:server</verify>
  <done>All project connector tests pass and TypeScript server check exits 0.</done>
</task>

<task type="auto">
  <name>Complete 7-Tab Projects Workspace UI (wire Notifications & Integrations tabs + Trello/MS-To-Do badges & Sync button)</name>
  <files>CMS/src/components/projects-addon/types.ts, CMS/src/components/projects-addon/projects-addon-workspace.tsx, CMS/src/components/projects-addon/tabs/integrations-tab.tsx</files>
  <action>
    1. Read `CMS/src/components/projects-addon/tabs/notifications-tab.tsx` and the bottom half of `CMS/src/components/projects-addon/projects-addon-workspace.tsx` (lines 310-505) to match exact prop signatures!
    2. Update `CMS/src/components/projects-addon/types.ts`:
       - Extend `ProjectTabKey` to `"overview" | "tasks" | "discussions" | "members" | "notifications" | "files" | "integrations"`.
       - Add optional `lastSyncedAt?: string | null` and `syncedCount?: number` on `ProjectIntegrationItem`.
    3. Update `CMS/src/components/projects-addon/projects-addon-workspace.tsx`:
       - Import `NotificationsTab` and `IntegrationsTab`.
       - Update `?tab=` URL sync allowlist and `visibleTabs` to include all 7 tabs in canonical order: `Overview`, `Tasks`, `Discussions`, `Team Members`, `Notifications` (`allow("project.notifications.view") || allow("project.dashboard.view")`), `Files`, `Integrations` (`allow("project.integrations.view") || allow("project.dashboard.view")`).
       - Render `<NotificationsTab ... />` and `<IntegrationsTab ... />` when their tab is active.
       - Ensure zero raw emojis and accessible single-row scrollable tab strip (`overflow-x-auto flex-nowrap`).
    4. Update `CMS/src/components/projects-addon/tabs/integrations-tab.tsx`:
       - Add Lucide icon badges for `trello` and `microsoft_todo` in `getAppBadge`.
       - Add a clean `Sync Now` button (`POST /projects/:id/integrations/:providerKey/sync`) on connected management cards with loading spinner and toast feedback.
    AVOID: Introducing any raw emoji characters or breaking existing tab props/test-ids.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>All 7 tabs render cleanly in ProjectsAddonWorkspace and cms:typecheck exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/project-connectors.test.ts` passes
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` both exit 0
- [ ] `projects-addon-workspace.tsx` renders all 7 tabs and contains 0 raw emojis
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
