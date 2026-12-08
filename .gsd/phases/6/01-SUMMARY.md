# Phase 6, Plan 6.1 Summary — Dynamic Mobile Super-App Bootstrap, RBAC Module Manifest, Offline Punch Idempotency & Push Token Vault

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/6/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Created / Modified

1. **`server/src/services/mobile-superapp.service.ts`** *(created)*
   - **9-Module Super-App Catalog (`MOBILE_SUPERAPP_MODULES`, `MOBILE_SUPERAPP_MODULE_KEYS`):** Consolidates all 5 WorkDo single-purpose mobile apps (`attendance`, `projects`, `sales`, `leads`, `tickets`) alongside `ess`, `approvals`, `chat`, and `calendar`.
   - **Dynamic RBAC & Tenant Entitlement Bootstrap (`buildBootstrapManifest`, `resolveTenantEntitlements`):**
     - Evaluates module visibility and `canCreate` / `canApprove` capabilities strictly from `(roles, permissions, entitledSlugs)` using `matchesPermissionCode` and normalized tenant suite/addon entitlements.
     - Strictly omits unauthorized or unentitled modules from both `modules` and `enabledModuleKeys` (unentitled tenant addons remain hidden even for Workspace Admins; standard employees without CRM/Sales/Project/Approval permissions receive only `attendance`, `tickets`, `ess`, `chat`, `calendar`).
     - Returns `{ tenantId, userId, generatedAt, branding, modules, enabledModuleKeys, offlinePolicy: { maxQueueSize: 50, requireGpsOnFieldVisit: true }, counts: { pendingApprovals, registeredDevices } }`.
   - **GPS-Validated Idempotent Offline Punch Sync (`syncOfflinePunches`, `listSyncedOfflinePunches`):**
     - Validates `offlineClientUuid`, `punchType` (`check_in` | `check_out`), `captureMode`, ISO `punchTime` (rejecting >24h future skew), batch limit (max 50), and numeric GPS bounds (`-90 <= latitude <= 90`, `-180 <= longitude <= 180`, rejecting `NaN`, partial coordinates, or out-of-range values with `status: "rejected"`).
     - Deduplicates replayed and intra-batch punches idempotently by `${tenantId}:${userId}:${offlineClientUuid}` returning `status: "duplicate"` without inserting duplicate records.
   - **Vault-Encrypted Push Device Registry (`registerPushDevice`, `listPushDevices`, `unregisterPushDevice`, `decryptPushToken`):**
     - Validates Expo (`ExponentPushToken[...]`) and FCM/APNs/WebPush tokens (>= 16 chars, no whitespace/control chars) and platform (`ios` | `android` | `web`).
     - Encrypts raw push tokens via `CredentialVaultService.encryptJson` bound to `${tenantId}:mobile_push:${userId}:${deviceId}` AAD and returns strictly masked tokens (`CredentialVaultService.maskSecret`, never plaintext or raw envelopes).
   - **Unified Mobile Approvals (`createMobileApprovalItem`, `listUnifiedApprovals`, `decideApproval`):**
     - Aggregates tenant-scoped pending/approved/rejected approvals for authorized managers/HR/admins and rejects double decisions with HTTP `409` (`ALREADY_DECIDED`), unauthorized callers with HTTP `403` (`APPROVAL_FORBIDDEN`), and cross-tenant lookups with HTTP `404` (`APPROVAL_NOT_FOUND`).
   - **Dual Store Persistence (`PrismaMobileSuperappStore` + `InMemoryMobileSuperappStore`):** Persists per-tenant state via Prisma `Setting` (`scope: "TENANT"`, `group: "mobile_superapp"`) with an injectable in-memory store for deterministic DB-free tests.

2. **`server/src/routes/mobile-superapp.routes.ts`** *(created)*
   - Exports `mobileSuperappRouter` guarded across all endpoints by `requireAuth` and `resolveTenantContext`:
     - `GET /bootstrap`
     - `POST /sync-offline-punches`
     - `GET /push/devices`
     - `POST /push/register`
     - `DELETE /push/:deviceId`
     - `GET /approvals/unified`
     - `POST /approvals/:id/decision`

3. **`server/src/index.ts`** *(modified — +2 / -0 lines)*
   - Imported `mobileSuperappRouter` and mounted it cleanly at `["/api/mobile", "/api/v1/mobile"]` without touching any unrelated routes.

4. **`server/src/services/__tests__/mobile-superapp.test.ts`** *(created)*
   - **13** Vitest unit & Express HTTP integration tests covering:
     - 9-module catalog and 5 consolidated WorkDo mobile verticals
     - Dynamic RBAC + tenant entitlement gating (employee, sales manager, project contributor, approval manager, workspace admin, restricted tenant entitlements, external guest)
     - Offline punch idempotency (`syncedCount` -> `duplicateCount` on replay & intra-batch duplicate), cross-user/cross-tenant key isolation, GPS bounds validation (`lat: 999`, `lon: -181`, `NaN`, partial coords), future timestamp rejection, and max queue size guard
     - Push token AES-256-GCM Vault encryption, `${tenantId}:mobile_push:${userId}:${deviceId}` cross-tenant/cross-user/cross-device AAD failure, masked reads, invalid token/platform rejection, and unregister lifecycle
     - Unified approvals decision lifecycle, HTTP `409` `ALREADY_DECIDED` double-decision guard, HTTP `403` non-approver guard, and cross-tenant isolation (`404`)
     - `PrismaMobileSuperappStore` tenant-scoped `Setting` persistence (`group: "mobile_superapp"`)
     - Express HTTP integration over `/api/v1/mobile/*` and `/api/mobile/*` including `401` unauthenticated rejection on all endpoints

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/mobile-superapp.test.ts` | **PASS — 1 test file, 13 / 13 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] `GET /api/v1/mobile/bootstrap` dynamically computes enabled Super-App modules from tenant entitlements and user RBAC roles/permissions so unauthorized or unentitled modules are never exposed
- [x] `POST /api/v1/mobile/sync-offline-punches` validates GPS bounds (`-90..90`, `-180..180`) and deduplicates replays idempotently by `${tenantId}:${userId}:${offlineClientUuid}`
- [x] `POST /api/v1/mobile/push/register` validates push tokens, encrypts raw tokens via `CredentialVaultService` (tenant AAD), and returns strictly masked device registrations
- [x] `GET /api/v1/mobile/approvals/unified` and `POST /api/v1/mobile/approvals/:id/decision` enforce idempotent approve/reject actions (`409 ALREADY_DECIDED`) with strict cross-tenant isolation
