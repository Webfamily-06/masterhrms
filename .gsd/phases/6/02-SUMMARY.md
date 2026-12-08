---
phase: 6
plan: 2
completed_at: 2026-12-08T11:55:00Z
duration_minutes: 8
status: complete
---

# Summary: Plan 6.2 — Mobile Super-App Core Store, RBAC Bootstrap Types, Unified API Client & Requests Typecheck Fix

## Results

- **Tasks:** 2/2 completed
- **Commits:** 0 (deferred to orchestrator wave commit)
- **Verification:** Passed (`npm --prefix mobile-app run typecheck` exited 0 with 0 TypeScript errors; ESLint on all 4 modified files exited 0 with 0 errors and 0 new warnings)

---

## Tasks Completed

| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Add `MOBILE_BOOTSTRAP` cache key to `storage.ts`, export `MobileBootstrapManifest` types and hydrate/persist/clear state in `app-store.ts`, and extend `hrms-api.ts` with strongly typed Super-App methods across Bootstrap, Offline Sync V2, Push Vault, Unified Approvals, Projects, Field Sales, CRM Leads, and Support Tickets | — (wave commit) | Complete |
| 2 | Fix pre-existing TypeScript union typing error in `mobile-app/app/(tabs)/requests.tsx` using strongly typed `TeamApprovalItem` without breaking existing approval UI or flows | — (wave commit) | Complete |

---

## Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `mobile-app/services/storage.ts` | Modified | Added `MOBILE_BOOTSTRAP: 'mhrms_mobile_bootstrap'` to `STORAGE_KEYS`. |
| `mobile-app/store/app-store.ts` | Modified | Exported `MobileSuperAppModuleKey`, `MobileSuperAppModuleDescriptor`, `MobileBootstrapBranding`, `MobileBootstrapOfflinePolicy`, `MobileBootstrapCounts`, and `MobileBootstrapManifest`. Added `mobileBootstrap` state and `setMobileBootstrap` action, hydrated `MOBILE_BOOTSTRAP` safely in `hydrate()`, cleared mismatched user bootstrap on `setSession()`, and cleared `MOBILE_BOOTSTRAP` via `removeItem()` + reset `mobileBootstrap: null` in `signOut()`. |
| `mobile-app/services/hrms-api.ts` | Modified | Preserved 100% of existing `hrmsApi` methods and signatures; typed `getTeamApprovals(): Promise<TeamApprovalItem[]>`; added strongly typed methods with safe `unwrapData`/`asArray` normalization for `getMobileBootstrap` (`GET /api/v1/mobile/bootstrap`), `syncOfflinePunchesV2` (`POST /api/v1/mobile/sync-offline-punches`), `registerMobilePushDevice` (`POST /api/v1/mobile/push/register`), `listMobilePushDevices` (`GET /api/v1/mobile/push/devices`), `unregisterMobilePushDevice` (`DELETE /api/v1/mobile/push/:deviceId`), `getUnifiedMobileApprovals` (`GET /api/v1/mobile/approvals/unified`), `decideUnifiedMobileApproval` (`POST /api/v1/mobile/approvals/:id/decision`), Projects (`getMobileProjects`, `getMobileProjectDetail`, `createMobileProjectTask`, `updateMobileProjectTask` via `/api/projects/workspace`, `/api/projects/:id/workspace-detail`, `/api/projects/:id/tasks`, `PUT /api/projects/:id/tasks/:taskId`), Field Sales (`getMobileSales`, `createMobileSale` via `/api/sales`), CRM Leads (`getMobileLeads`, `createMobileLead`, `updateMobileLeadStage` via `/api/crm/leads`, `PUT /api/crm/leads/:id`), and Support Tickets (`getMobileTickets`, `createMobileTicket`, `replyMobileTicket` via `/api/helpdesk/tickets`, `POST /api/helpdesk/tickets/:id/comments` with graceful 404 fallback to `/reply`). |
| `mobile-app/app/(tabs)/requests.tsx` | Modified | Imported `TeamApprovalItem` and `TeamApprovalKind` from `@/services/hrms-api`, typed `useQuery<TeamApprovalItem[]>`, added `asApprovalKind()` guard, and preserved 100% of existing My Requests and Team Approvals (leave, regularization, profile change) UI and actions with zero TypeScript errors. |

---

## Deviations Applied

- **Live server endpoint alignment (strictly within `mobile-app/services/hrms-api.ts`)**: Verified Master HRMS live server route contracts before implementing client methods:
  - `updateMobileProjectTask` uses `PUT /api/projects/:id/tasks/:taskId` (matching `projects-workspace.routes.ts:1192`).
  - `updateMobileLeadStage` uses `PUT /api/crm/leads/:id` (matching `crm.routes.ts:173`).
  - `replyMobileTicket` targets live `POST /api/helpdesk/tickets/:id/comments` (matching `helpdesk.routes.ts:333`) with automatic `ApiError` 404 fallback to `POST /api/helpdesk/tickets/:id/reply`.
  - Aligned `MobilePushDeviceRegistration` (`maskedPushToken`), `MobileSuperAppModuleDescriptor` (`icon`, `workdoMobileApp`), `OfflinePunchSyncItemResult`, and `UnifiedMobileApprovalItem` fields with Plan 6.1's `MobileSuperappService` contracts.

---

## Verification

| Check | Status | Evidence |
|-------|--------|----------|
| `npm --prefix mobile-app run typecheck` | Pass | `tsc --noEmit` exited `0` with `0` errors (down from 9 pre-existing TS2339 errors in `app/(tabs)/requests.tsx`) |
| `npx eslint services/storage.ts store/app-store.ts services/hrms-api.ts "app/(tabs)/requests.tsx"` (in `mobile-app/`) | Pass | Exited `0` with `0` errors (`0` new warnings; only 5 pre-existing `@typescript-eslint/array-type` warnings in unchanged `DashboardPayload`) |
| Scope guard (`git status --short -- mobile-app`) | Pass | Only the 4 planned `mobile-app/*` files modified; `0` `server/*` files touched; `0` git staging/commits performed |

---

## Must-Haves Confirmed

- `mobile-app/services/storage.ts` exports `STORAGE_KEYS.MOBILE_BOOTSTRAP`.
- `mobile-app/store/app-store.ts` exports `MobileSuperAppModuleKey`, `MobileSuperAppModuleDescriptor`, and `MobileBootstrapManifest`, and hydrates, persists, switches-safely, and clears `mobileBootstrap`.
- `mobile-app/services/hrms-api.ts` preserves 100% of existing methods and exposes strongly typed methods for Mobile Super-App Core + all 5 WorkDo mobile verticals matching live Master HRMS endpoints.
- `mobile-app/app/(tabs)/requests.tsx` passes `tsc --noEmit` with 0 errors while preserving all existing leave, regularization, and profile change approval behavior.
