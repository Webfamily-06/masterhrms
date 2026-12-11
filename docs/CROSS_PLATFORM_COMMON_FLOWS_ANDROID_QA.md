# MasterHRMS — Cross-Platform Common Flows Android QA Matrix

**App Package:** `com.masterhrms.app` (`mobile-app/app.json`, v2.0.6)  
**Compile Verification:** `cd mobile-app && npm run typecheck` → **PASS (0 errors)**  
**Backend API Verification:** `server/tests/common-flows-e2e.test.ts` → **PASS (5/5)**

| Flow | Expected Result | Actual Result | API Result | Recovery Result | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| Minimum Version Block (`v1.5.0 < v2.0.0`) | Hard gate to `system-status?mode=minimum_version_block` | Verified via `bootstrap-orchestrator` + API | `200` (`decision: minimum_version_block, blocking: true`) | Play Store redirect (`market://` → HTTPS) | **PASS (API/Logic); Physical Device PENDING** | `CF-02`, `version-controller.ts` |
| Force Update & Store Unavailable | Opens Play Store; falls back to `store_unavailable` if Play Store absent | Verified fallback chain | `200` (`decision: force_update`) | Retry Store Redirect button | **PASS (Logic); Physical Device PENDING** | `openPlatformStore()` |
| Version Deprecated | Non-blocking deprecation warning with "Continue for Now" | Verified in `loading.tsx` + `system-status.tsx` | `200` (`decision: version_deprecated`) | Continue or Update | **PASS** | `CF-02` |
| Super Admin Mobile Block | Blocks Super Admin on Android with Web-only notice | Verified via API + `loading.tsx` | `403 SUPER_ADMIN_MOBILE_ACCESS_DENIED` | Sign in with Employee/HR account | **PASS** | `CF-04` |
| Unified Bootstrap & Feature Flags | Hydrates tenant, roles, permissions, `coreModules`, `activeAddons`, subscription | Verified via API + `bootstrap-orchestrator.ts` | `200` | Explicit `config_failure` retry + Offline Mode | **PASS** | `CF-04` |
| Bug Report Sheet (`sheets/bug-report`) | Submits with safe Android diagnostics, strips tokens, shows `BUG-...` ref | Verified via API + `tsc --noEmit` | `201` (`BUG-YYYYMMDD-XXXXXX`) | Inline validation + error retry | **PASS** | `CF-05` |
| Android Permissions (`POST_NOTIFICATIONS`, Camera, Location, Media, Mic) + Open Settings | Native runtime prompt + `Linking.openSettings()` on permanent denial | Configured in `app.json` + `permissions.ts` + `app/permissions.tsx` | N/A | Open Settings + return refresh | **BLOCKED (No USB Android device attached)** | `adb devices` empty on Windows host |
| Offline Attendance & Reconnect Sync | Buffers UUID punches locally and auto-syncs on NetInfo reconnect | Preserved in `app/offline.tsx` + `_layout.tsx` | `/api/v1/me/smart-attendance/offline-sync` | Retains queue on sync failure | **PASS (Code/Regression); Physical Airplane-Mode Test PENDING** | `app/offline.tsx` |
