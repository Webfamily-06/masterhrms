# Phase 4, Plan 4.4 Summary — 7-Tab Projects Workspace Completion & Vault-Backed External Connector Sync

- **Status:** Completed (Vitest + Server TypeScript + CMS TypeScript verified)
- **Plan:** `.gsd/phases/4/04-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/project-connectors.service.ts`** *(created)*
   - **10-Provider Connector Catalog (`PROJECT_INTEGRATION_CATALOG` & `PROJECT_CONNECTOR_PROVIDER_KEYS`):** Registers all 7 Management connectors (`github`, `clickup`, `asana`, `jira`, `trello`, `microsoft_todo`, `wrike`) and 3 Communications connectors (`slack`, `telegram`, `whatsapp`).
   - **Vault Encryption & SSRF Protection (`ProjectConnectorsService.saveConnectorConfig`):**
     - Validates optional self-hosted/custom `baseUrl` via `assertSafeOutboundUrl` (rejecting loopback, RFC-1918, cloud IMDS `169.254.169.254`, non-HTTPS, and DNS rebinding with `SsrfGuardError` HTTP `400`).
     - Encrypts `apiToken` and `webhookSecret` at rest using `CredentialVaultService.encryptJson` with tenant+project+provider AAD (`${tenantId}:project_connector:${projectId}:${providerKey}`), preserves existing secrets on masked/partial updates, and returns strictly masked metadata (`hasApiToken`, `maskedToken`, `hasWebhookSecret`, `maskedWebhookSecret`, `lastSyncedAt`, `syncedCount`) on all read/save responses.
     - Persists encrypted connector state in Prisma `Setting` (`scope: "TENANT"`, `group: "project_connectors"`) with `InMemoryProjectConnectorsStore` support for isolated tests.
   - **Canonical Task Normalization (`ProjectConnectorsService.normalizeExternalTask`):** Maps Jira (`key`, `fields.summary`, `fields.status.name`, `fields.priority.name`, `fields.duedate`, `fields.labels`), Trello (`id`, `name`, `idList`, `due`, `labels`), Asana (`gid`, `name`, `completed`, `due_on`, `notes`), Microsoft To Do (`id`, `title`, `status`, `importance`, `dueDateTime.dateTime`), GitHub, ClickUp, and Wrike payloads into canonical `NormalizedProjectTask` objects with deterministic `externalKey = "${providerKey}:${externalId}"`.
   - **Idempotent Task Sync (`ProjectConnectorsService.syncExternalTasks`):** Deduplicates incoming items both against `existingExternalKeys` (and persisted sync keys) and within the same batch so re-running sync updates existing mappings in place and creates `0` duplicate tasks, returning `{ providerKey, syncedCount, created, updated, skipped, lastSyncedAt, createdTasks, updatedTasks, tasks }`.

2. **`server/src/routes/projects-workspace.routes.ts`** *(modified)*
   - Extended `DEFAULT_INTEGRATION_CATALOG` from `PROJECT_INTEGRATION_CATALOG` to register all 10 providers including `trello` and `microsoft_todo`.
   - Upgraded `GET /:id/integrations` (`requireProjectPerm("project.integrations.view")`) to merge `ProjectIntegrationConnection` rows with Vault-backed masked metadata (`hasApiToken`, `maskedToken`, `baseUrl`, `workspaceKey`, `lastSyncedAt`, `syncedCount`).
   - Upgraded `PUT /:id/integrations/:providerKey` (`requireProjectPerm("project.integrations.manage", true)`) to validate `baseUrl` via `assertSafeOutboundUrl` (HTTP `400` on SSRF) and encrypt credentials via `ProjectConnectorsService.saveConnectorConfig` while preserving backward-compatible toggle/scope upsert behavior.
   - Added `POST /:id/integrations/:providerKey/sync` (`requireProjectPerm("project.integrations.manage", true)`) delegating normalization/deduplication to `ProjectConnectorsService.syncExternalTasks` and idempotently creating/updating `ProjectTask` rows keyed by `customFields.externalKey`.
   - Preserved all existing endpoints (`/public/:token`, `/workspace`, `/tasks`, `/discussions`, `/members`, `/files`, `/notifications`, `/integrations`) without breaking changes.

3. **`server/src/services/__tests__/project-connectors.test.ts`** *(created)*
   - Added **10** Vitest unit and Express HTTP router integration tests verifying:
     - All 10 catalog connectors registered (`github`, `clickup`, `asana`, `jira`, `trello`, `microsoft_todo`, `wrike`, `slack`, `telegram`, `whatsapp`).
     - Vault AES-256-GCM encryption, masked reads, secret preservation on masked updates, and cross-tenant / cross-project AAD decryption isolation.
     - SSRF rejection (`SsrfGuardError` HTTP `400`) on `169.254.169.254`, `127.0.0.1`, `localhost`, RFC-1918 (`10.x`, `192.168.x`), and DNS rebinding hostnames, plus acceptance of valid public HTTPS custom URLs.
     - Payload normalization for Jira, Trello, Asana, Microsoft To Do, GitHub, ClickUp, and Wrike.
     - Idempotent re-sync deduplication (0 duplicate tasks on replay both in-service and end-to-end across `GET/PUT/POST` Express routes).

4. **`CMS/src/components/projects-addon/types.ts`** *(modified)*
   - Extended `ProjectTabKey` to all 7 Diamond Tree tabs: `"overview" | "tasks" | "discussions" | "members" | "notifications" | "files" | "integrations"`.
   - Added optional Vault/sync fields (`baseUrl`, `workspaceKey`, `hasApiToken`, `maskedToken`, `hasWebhookSecret`, `maskedWebhookSecret`, `lastSyncedAt`, `syncedCount`) to `ProjectIntegrationItem`.

5. **`CMS/src/components/projects-addon/projects-addon-workspace.tsx`** *(modified)*
   - Imported and rendered `NotificationsTab` and `IntegrationsTab` alongside the existing 5 tabs.
   - Updated `?tab=` URL sync allowlist and `visibleTabs` to include all 7 Diamond Tree tabs in canonical order (`Overview`, `Tasks`, `Discussions`, `Team Members`, `Notifications`, `Files`, `Integrations`) with RBAC gating (`project.notifications.view` / `project.dashboard.view` and `project.integrations.view` / `project.dashboard.view`).
   - Upgraded the tab strip to an accessible single-row horizontally scrollable `role="tablist"` (`flex-nowrap overflow-x-auto snap-x snap-proximity`, `focusgroup="tablist nomemory"`, keyboard roving focus with selection-by-activation, non-layout-shifting `aria-selected` pseudo-element border underline + diamond shape indicator, `scrollIntoView` on active tab change, and `role="tabpanel"`).
   - Verified `0` raw emojis.

6. **`CMS/src/components/projects-addon/tabs/integrations-tab.tsx`** *(modified)*
   - Added Lucide icon badges for `trello` (`Kanban`, `bg-sky-600`) and `microsoft_todo` (`ListChecks`, `bg-indigo-600`).
   - Added a per-card `Sync Now` action (`POST /projects/:id/integrations/:providerKey/sync`) on connected management cards using `@/components/ui/button` with `RefreshCw` spinner, `Last synced` / `Vault Secured` status display, toast feedback, and query cache invalidation.
   - Verified `0` raw emojis.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/project-connectors.test.ts` | **PASS — 1 test file, 10 / 10 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |
| CMS Typecheck | `npm run cms:typecheck` | **PASS — 0 TypeScript errors** (exit 0) |
| Zero-Emoji Audit | Extended_Pictographic scan on all 3 modified CMS files | **PASS — 0 raw emojis** |

## Notes for Orchestrator

- `server/src/tests/projects-addon-rbac.test.ts` (outside this plan's `files_modified` allowlist) currently asserts the legacy 8-provider list on `DEFAULT_INTEGRATION_CATALOG` (`github`, `clickup`, `asana`, `jira`, `wrike`, `slack`, `telegram`, `whatsapp`). Updating that legacy assertion to include `trello` and `microsoft_todo` should be scheduled during wave consolidation.

## Must-Haves Verified

- [x] Projects Workspace renders all 7 Diamond Tree tabs (`Overview`, `Tasks`, `Discussions`, `Team Members`, `Notifications`, `Files`, `Integrations`) with RBAC gating (`project.notifications.view`, `project.integrations.view`) and 0 raw emojis
- [x] All 10 project external connectors (`github`, `clickup`, `asana`, `jira`, `trello`, `microsoft_todo`, `wrike`, `slack`, `telegram`, `whatsapp`) are registered with `CredentialVaultService` AES-256-GCM encryption (masked reads) and `assertSafeOutboundUrl` SSRF protection
- [x] External issue/task sync normalizes Jira, Trello, Asana, and Microsoft To Do items into canonical `NormalizedProjectTask` payloads idempotently by `externalKey = "${providerKey}:${externalId}"` with 0 duplicate tasks on replay
