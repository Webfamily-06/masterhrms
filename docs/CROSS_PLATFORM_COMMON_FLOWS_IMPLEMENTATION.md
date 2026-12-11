# MasterHRMS — Cross-Platform Common App Flows Implementation Report

## 1. All 19 Previously Pending Flows — Now Implemented

| # | Pending Flow | Backend | Android | iOS | Web | Implementation Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Force Update | `VersionPolicyService` (`forceUpdate`) | `version-controller.ts` + `system-status.tsx` | Same (App Store URL) | `VersionUpdateBanner.tsx` | Semver-enforced blocking update screen + store redirect |
| 2 | Minimum Version Block | `VersionPolicyService` (`minimum_version_block`) | `bootstrap-orchestrator.ts` + `system-status.tsx` | Same | `VersionUpdateBanner.tsx` | Blocks versions `< minimumSupportedVersion` strictly via numeric semver |
| 3 | Version Deprecated | `VersionPolicyService` (`deprecatedVersions` + `updateDeadline`) | `loading.tsx` → `system-status?mode=version_deprecated` | Same | `VersionUpdateBanner.tsx` | Non-blocking warning with Continue option until deadline passes |
| 4 | Store Unavailable | `storeUrl` + `androidPackageId` | `openPlatformStore()` fallback chain | `Linking.canOpenURL` guard | Safe reload fallback | Transitions cleanly to `system-status?mode=store_unavailable` with Retry |
| 5 | Bug Report | `BugReportService` + `/api/v1/common/bug-reports` | `app/sheets/bug-report.tsx` + Profile row | Native `formSheet` | `BugReportDialog.tsx` + `/me/report-bug` | 10 categories, 4 severities, optional screenshot, zero-PII scrubbing, `BUG-...` ref ID |
| 6 | Splash | `/public/app-config` + `/public/version-policy` | `app/index.tsx` | `app/index.tsx` | Next.js shell | Preserved orbital splash + fast version/auth routing |
| 7 | Onboarding | N/A | `app/onboarding.tsx` (preserved 3-step flow) | Same | N/A | Preserved existing completed onboarding with SecureStore persistence |
| 8 | Bootstrap | `GET /api/v1/common/bootstrap` | `bootstrap-orchestrator.ts` + `app/loading.tsx` | Same | `WorkspaceShell` + `CommonFlowHost` | Single-flight race-safe initialization with Retry & Offline fallback |
| 9 | Tenant Resolution | `bootstrap` `TENANT_CONTEXT_INVALID` guard | `system-status?mode=tenant_invalid` | Same | `WorkspaceShell` tenant guard | Server-verified tenant binding; never trusts arbitrary client tenant ID |
| 10 | Role Loading | `bootstrap` (`roles`, `workspaceRole`, `permissions`) | `mergeAuthMe` + `system-status?mode=role_missing` | Same | `useNavigationResolver` + `AccessDenied` | Prevents rendering restricted modules before permissions resolve |
| 11 | Feature Flag Loading | `bootstrap` (`coreModules`, `activeAddons`, `featureFlags`) | `setMobileBootstrap` + safe fallback | Same | `isEntitled()` + `CoreModuleLockedView` | Tenant-scoped module & add-on entitlements from `TenantModule`/`TenantAddon` |
| 12 | Notification Permission | N/A | `permissions.ts` (`POST_NOTIFICATIONS` + 5 channels) | `expo-notifications` iOS perms | `browser-permissions.ts` (`Notification`) + `/me/permissions` | Real platform permission checks |
| 13 | Camera Permission | N/A | `expo-camera` runtime check | `NSCameraUsageDescription` | `navigator.mediaDevices` check | Real runtime flow across all 3 platforms |
| 14 | Gallery Permission | N/A | `expo-media-library` (`READ_MEDIA_IMAGES`) | `NSPhotoLibraryUsageDescription` | Honest `unsupported` (uses browser file picker) | Never fakes granted on Web |
| 15 | Location Permission | N/A | `expo-location` (`ACCESS_FINE_LOCATION`) | `NSLocationWhenInUseUsageDescription` | `navigator.geolocation` check | Integrated with Smart Attendance & Offline Punch |
| 16 | Microphone Permission | N/A | `expo-audio` (`RECORD_AUDIO`) | `NSMicrophoneUsageDescription` | `navigator.mediaDevices` audio check | Integrated with Voice Notes & WebRTC calls |
| 17 | Permission Denied | N/A | `app/permissions.tsx` + `system-status?mode=permission_denied` | Same | `/me/permissions` denied banner | Clear denied vs permanently blocked UI |
| 18 | Open Device Settings | N/A | `openAppPermissionSettings()` (`Linking.openSettings`) | `Linking.openSettings()` | Browser site-settings guidance banner | Platform-appropriate recovery without crashing |
| 19 | Configuration Failure | `CONFIGURATION_FAILURE` code | `bootstrap-orchestrator.ts` + `system-status?mode=config_failure` | Same | `error-mapper.ts` + `ErrorState` | Explicit retry + Offline Mode escape hatch |

## 2. Baseline 80 Flows — Verified & Hardened

- **HTTP Error Mapping (`400, 401, 402, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 504`):** Centralized in `mobile-app/common-flows/errors/error-mapper.ts` and `CMS/src/common-flows/errors/error-mapper.ts` with idempotent-only auto-retry rules and animated SVG `<EmptyState />` illustration mapping.
- **Subscription Lifecycle (`16` flows):** Server-authoritative lifecycle computed in `GET /api/v1/common/bootstrap` (`active`, `renewal_7d`, `renewal_3d`, `renewal_1d`, `grace_period`, `trial_active`, `trial_expiring`, `trial_expired`, `payment_pending`, `payment_failed`, `expired`, `suspended`) — never uses local device clock!
- **Maintenance (`4` flows):** Full HTTP 503 lockout (`maintenance.ts`, with Super Admin bypass & `/public/version-policy` whitelist) remains strictly decoupled from partial/scheduled/completed maintenance announcements (`global_notifications`).
- **Offline Attendance & Sync:** Preserved intact (`mobile-app/app/offline.tsx` + `_layout.tsx` NetInfo auto-sync).
- **HRMS Operational Errors:** Canonical codes (`GPS_UNAVAILABLE`, `OUTSIDE_GEOFENCE`, `PUNCH_SYNC_CONFLICT`, `PAYROLL_NOT_PUBLISHED`, `PAYSLIP_UNAVAILABLE`, `DOCUMENT_GENERATION_FAILED`, `UNSUPPORTED_FILE`, `FILE_EXPIRED`, `DUPLICATE_SUBMISSION`, `VIDEO_CALL_FAILED`, `CHAT_MESSAGE_FAILED`) mapped uniformly on Mobile & Web.
