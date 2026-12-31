# DEP-004 — Expo EAS Project Configuration & Push Notifications Runbook

**Upstream References:** `P4-DEP-004`, `P2-SA11-006`  
**Status:** `EXTERNAL_DEPENDENCY` (repo-side diagnostics & env fallback complete; real EAS project binding pending)  
**Owner:** Project Owner / Mobile Ops  

> **Policy:** Never invent, hardcode, or commit a fake EAS `projectId` UUID.

## Verified Current Repository State

1. `mobile-app/app.json`: does **not** currently contain `expo.extra.eas.projectId` (intentionally left unset until real EAS project binding).
2. `mobile-app/services/push-notifications.ts`:
   - `getEasProjectId()` resolves project ID in order:
     1. `Constants.easConfig.projectId`
     2. `Constants.expoConfig.extra.eas.projectId`
     3. `process.env.EXPO_PUBLIC_EAS_PROJECT_ID` (added in Phase 5)
   - Exports `getPushConfigDiagnostics()` returning `{ hasEasProjectId, source, platform, isExpoGoRuntime, nativeFallbackSupported }` without exposing secrets.
   - **Development / Expo Go:** `registerDevicePushToken()` returns `{ registered: false, reason: 'expo-go-unsupported' }` cleanly without throwing; web returns `'web-unsupported'`.
   - **Standalone Builds:** Prefers `getExpoPushTokenAsync({ projectId })` when a real `projectId` is present; falls back cleanly to native `getDevicePushTokenAsync()` (`fcm` on Android / `apns` on iOS).
   - **Session Safety:** Push metadata tracks `userId`, `tenantId`, and `deviceId` so switching user/tenant always re-registers and sign-out calls `DELETE /api/notifications/push/device-token`.

## Required Owner / Mobile Ops Setup Steps

1. Link the app to your real Expo account/organization:
   ```powershell
   cd mobile-app
   eas init
   ```
   (This writes the real `expo.extra.eas.projectId` into `mobile-app/app.json`, or alternatively configure `EXPO_PUBLIC_EAS_PROJECT_ID` in EAS Build / CI secrets.)
2. Provision FCM v1 credentials (Android) and APNs Auth Key (iOS) in Expo EAS Credentials manager.
3. Build a standalone dev/preview binary (`eas build --profile preview`) and verify:
   - `getPushConfigDiagnostics()` reports `hasEasProjectId: true`.
   - `POST /api/notifications/push/device-token` stores an `expo` token.
   - Foreground/background/cold-start delivery and deep-link routing (including Manager Portal routes `/ess/manager-hub`) work across Android and iOS.
   - Sign-out revokes the token cleanly.
