# MasterHRMS — Cross-Platform Common Flows Release Readiness Checklist

## 1. Automated Verification Gate

- [x] `cd server && npx tsc --noEmit` — **PASS (0 errors)**
- [x] `cd CMS && npx tsc --noEmit` — **PASS (0 errors)**
- [x] `cd mobile-app && npm run typecheck` — **PASS (0 errors)**
- [x] `cd server && npx tsx tests/common-flows-e2e.test.ts` — **PASS (5/5 PASSED, 0 FAILED)**
- [x] `cd server && npx tsx tests/global-notifications-e2e.test.ts` — **PASS (8/8 PASSED, 0 FAILED)**
- [x] Zero unnecessary database migrations added (reused `Setting`, `Tenant`, `TenantModule`, `TenantAddon`, `TenantSubscription`, `User`, `UserRole`, `WorkspaceRole`, `DeviceSession`).
- [x] Zero hardcoded version policies, zero hardcoded subscription states, zero external placeholder images, zero PII/token leakage in Bug Report diagnostics.
- [x] Existing onboarding (`mobile-app/app/onboarding.tsx`), authentication, offline attendance (`mobile-app/app/offline.tsx`), HR modules, and Employee modules preserved intact.

## 2. All 99 Flows Status Summary

- **80 Baseline Flows:** Verified & hardened through centralized HTTP `400–504` error mappers, server-authoritative subscription lifecycle, maintenance separation, offline attendance sync preservation, and canonical HRMS operational error codes.
- **19 Pending Flows:** All 19 implemented across Backend, Android, iOS, and Web (`Force Update`, `Minimum Version Block`, `Version Deprecated`, `Store Unavailable`, `Bug Report`, `Splash`, `Onboarding`, `Bootstrap`, `Tenant Resolution`, `Role Loading`, `Feature Flag Loading`, `Notification Permission`, `Camera Permission`, `Gallery Permission`, `Location Permission`, `Microphone Permission`, `Permission Denied`, `Open Device Settings`, `Configuration Failure`).

## 3. Environment-Dependent Physical Hardware Sign-Off (Explicitly Tracked — Not Faked)

Before cutting a public store release (`Play Store` / `App Store`), run on physical hardware:
1. **Physical Android Device (`arm64-v8a`):** Verify Play Store `market://` redirect, Android 13+ `POST_NOTIFICATIONS` + Camera/Location/Media/Mic permission denial & `Linking.openSettings()` round-trip, airplane-mode offline punch buffer & reconnect sync.
2. **Physical iPhone (macOS/Xcode/EAS IPA):** Verify App Store redirect, Face ID 30-second resume lock, iOS `Info.plist` permission prompts & Settings round-trip, and iOS Notification Service Extension (`NSE`) for rich lock-screen push thumbnails.
3. **Production Env Variables:** Ensure `ANDROID_PLAY_STORE_URL`, `IOS_APP_STORE_URL`, `MASTERHRMS_APP_VERSION`, `MASTERHRMS_MIN_APP_VERSION`, and valid `FIREBASE_SERVICE_ACCOUNT_JSON` are configured in production deployment settings.
