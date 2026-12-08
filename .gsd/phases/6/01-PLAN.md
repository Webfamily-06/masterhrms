---
phase: 6
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/mobile-superapp.service.ts
  - server/src/routes/mobile-superapp.routes.ts
  - server/src/index.ts
  - server/src/services/__tests__/mobile-superapp.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "GET /api/v1/mobile/bootstrap dynamically computes the user's enabled WorkDo Super-App modules (attendance, projects, sales, leads, tickets, ess, approvals, chat, calendar) from tenant entitlements and user RBAC roles/permissions so unauthorized modules are never exposed"
    - "POST /api/v1/mobile/sync-offline-punches validates GPS coordinates (-90..90 / -180..180) and deduplicates replayed punches idempotently by ${tenantId}:${userId}:${offlineClientUuid}"
    - "POST /api/v1/mobile/push/register validates Expo/FCM/APNs push tokens, encrypts raw tokens via CredentialVaultService (tenant-AAD), and returns strictly masked device registrations"
    - "GET /api/v1/mobile/approvals/unified and POST /api/v1/mobile/approvals/:id/decision aggregate pending approvals and process idempotent approve/reject actions with cross-tenant isolation"
  artifacts:
    - "server/src/services/mobile-superapp.service.ts exists and exports MobileSuperappService and MOBILE_SUPERAPP_MODULES"
    - "server/src/routes/mobile-superapp.routes.ts exists and exports mobileSuperappRouter"
    - "server/src/index.ts mounts mobileSuperappRouter at /api/mobile and /api/v1/mobile"
    - "server/src/services/__tests__/mobile-superapp.test.ts passes under vitest"
  key_links:
    - "mobile-superapp.service.ts uses CredentialVaultService from ./security/credential-vault.service"
    - "mobile-superapp.routes.ts enforces requireAuth and resolveTenantContext across all endpoints"
---

# Plan 6.1: Dynamic Mobile Super-App Bootstrap, RBAC Module Manifest, Offline Punch Idempotency & Push Token Vault

<objective>
Build the unified backend orchestration layer for Master HRMS's Expo Mobile Super-App so a single installed app dynamically unlocks all 5 WorkDo mobile verticals (`Attendance`, `Projects`, `Sales`, `Leads`, `Support Tickets`) plus ESS & Approvals based on tenant entitlements and user RBAC permissions — eliminating WorkDo's manual 5-app white-label source recompilation.

Purpose: Provide dynamic tenant RBAC module manifests, GPS-validated idempotent offline punch synchronization, Vault-encrypted push token registration, and unified approvals for `mobile-app/`.
Output: `MobileSuperappService`, `mobile-superapp.routes.ts`, mounting in `server/src/index.ts`, and passing Vitest suite (`mobile-superapp.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/unified-catalog.service.ts
- server/src/routes/app-config.routes.ts
- server/src/index.ts
</context>

<tasks>

<task type="auto">
  <name>Build MobileSuperappService (dynamic RBAC module bootstrap, GPS-validated idempotent offline punch sync, Vault push registry, unified approvals)</name>
  <files>server/src/services/mobile-superapp.service.ts, server/src/services/__tests__/mobile-superapp.test.ts</files>
  <action>
    1. Create `server/src/services/mobile-superapp.service.ts`:
       - Export `MOBILE_SUPERAPP_MODULES` covering all 9 Super-App modules (highlighting the 5 consolidated WorkDo mobile apps):
         - `attendance` (Geo/Biometric Attendance App — core ESS, always available)
         - `projects` (Project Management App — requires tenant suite/addon `projects` + admin or `project.dashboard.view` / `project.projects.view` / `project.tasks.view`)
         - `sales` (Field Sales & Orders App — requires tenant suite/addon `commerce`/`sales` + admin or `sales.view` / `commerce.sales.view` / `invoices.view`)
         - `leads` (CRM Lead Management App — requires tenant suite/addon `crm` + admin or `crm.leads.view`)
         - `tickets` (Support Ticket & Helpdesk App — requires tenant suite/addon `support`/`helpdesk` + admin or `support.tickets.view` / `hrm.helpdesk` / ESS ticket submission)
         - `ess` (Employee Self-Service, Payslips, Leave, EWA)
         - `approvals` (Unified Manager/HR Approvals — unlocked for managers/HR/admins or `approvals.manage` / `leave.approve`)
         - `chat` (Team Chat & Announcements)
         - `calendar` (Calendar, Shifts & Bookings)
       - `buildBootstrapManifest({ tenantId, userId, roles, permissions, entitledSlugs?, tenantName?, primaryColor?, timezone? })`:
         - Evaluates exact module visibility & read/write capability flags (`canCreate`, `canApprove`) per module strictly from `(roles, permissions, entitledSlugs)`.
         - Returns `{ tenantId, userId, generatedAt, branding, modules, enabledModuleKeys, offlinePolicy: { maxQueueSize: 50, requireGpsOnFieldVisit: true }, counts: { pendingApprovals, registeredDevices } }`.
       - `syncOfflinePunches(tenantId, userId, punches[])`:
         - Validates each punch: `offlineClientUuid` non-empty, `punchType` in `["check_in", "check_out"]`, ISO `punchTime` valid and not > 24h in future, and if `latitude`/`longitude` provided verifies numeric `-90 <= lat <= 90` and `-180 <= lon <= 180` (rejecting NaN or out-of-range coordinates with `status: "rejected"`).
         - Deduplicates idempotently by `${tenantId}:${userId}:${offlineClientUuid}` so replayed batches return `status: "duplicate"` without creating duplicate punch records.
         - Returns `{ total, syncedCount, duplicateCount, rejectedCount, results }`.
       - `registerPushDevice(tenantId, userId, { deviceId, platform: "ios" | "android" | "web", pushToken, appVersion?, deviceName? })`:
         - Validates push token format (Expo `ExponentPushToken[...]` or non-empty FCM/APNs/WebPush token >= 16 chars).
         - Encrypts `pushToken` via `CredentialVaultService.encryptJson` bound to `${tenantId}:mobile_push:${userId}:${deviceId}` AAD; returns strictly masked token (`CredentialVaultService.maskSecret`, never plaintext).
         - `listPushDevices(tenantId, userId)` & `unregisterPushDevice(tenantId, userId, deviceId)`.
       - `listUnifiedApprovals(tenantId, userId, { roles, status? })`, `createMobileApprovalItem` (seed/ingestion helper), and `decideApproval(tenantId, approvalId, { actorId, decision: "approved" | "rejected", comment? })` enforcing idempotency (HTTP 409 `ALREADY_DECIDED` if already finalized) and cross-tenant isolation.
       - Persist cleanly per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "mobile_superapp"`) + injectable `InMemoryMobileSuperappStore`.
    2. Create `server/src/services/__tests__/mobile-superapp.test.ts` testing:
       - Dynamic RBAC module gating: standard employee without CRM/Sales/Project permissions only gets `attendance`, `ess`, `tickets`, `chat`, `calendar` (`projects`/`sales`/`leads`/`approvals` hidden!); Sales Manager with `crm.leads.view` + `sales.view` unlocks `leads` + `sales`; Workspace Admin unlocks all entitled modules; unentitled tenant addon hides module even for admin!
       - Offline punch replay idempotency (`syncedCount` -> `duplicateCount` on replay) + invalid GPS coordinate rejection (`lat: 999` rejected cleanly).
       - Push device registration encrypts token via Vault AES-256-GCM (masked reads, cross-tenant AAD isolation) + unregister.
       - Unified approvals decision lifecycle + HTTP 409 double-decision guard + cross-tenant isolation.
    AVOID: Returning raw push tokens on reads or letting unpermitted roles unlock Sales/Leads/Projects modules.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/mobile-superapp.test.ts && npm run typecheck:server</verify>
  <done>All mobile super-app unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Create mobile-superapp.routes.ts and mount at /api/mobile and /api/v1/mobile in server/src/index.ts</name>
  <files>server/src/routes/mobile-superapp.routes.ts, server/src/index.ts, server/src/services/__tests__/mobile-superapp.test.ts</files>
  <action>
    1. Create `server/src/routes/mobile-superapp.routes.ts` guarded by `requireAuth, resolveTenantContext`:
       - `GET /bootstrap` (resolves user roles/permissions & tenant entitlements, returns `MobileSuperappService.buildBootstrapManifest(...)`)
       - `POST /sync-offline-punches`
       - `GET /push/devices`, `POST /push/register`, `DELETE /push/:deviceId`
       - `GET /approvals/unified`, `POST /approvals/:id/decision`
    2. Mount `mobileSuperappRouter` in `server/src/index.ts` at `/api/mobile` and `/api/v1/mobile`.
    3. Extend `server/src/services/__tests__/mobile-superapp.test.ts` with Express HTTP integration tests verifying 401 unauthenticated rejection, RBAC-scoped `GET /api/v1/mobile/bootstrap`, idempotent `POST /api/v1/mobile/sync-offline-punches`, Vault-masked `POST /api/v1/mobile/push/register`, and `POST /api/v1/mobile/approvals/:id/decision` (200 + 409).
    AVOID: Modifying any unrelated routes in `server/src/index.ts`.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/mobile-superapp.test.ts && npm run typecheck:server</verify>
  <done>All mobile super-app service & router integration tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/mobile-superapp.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Unpermitted roles cannot unlock Sales/Leads/Projects, replayed offline punches deduplicate, and push tokens are encrypted via Vault
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
