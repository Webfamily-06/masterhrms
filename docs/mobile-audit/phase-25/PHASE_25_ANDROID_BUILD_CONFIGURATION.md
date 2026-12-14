# MASTERHRMS Phase 25 — Android Build Configuration Audit

**Date:** 2026-12-14  
**Package / Namespace:** `com.masterhrms.app` (`app.json`, `android/app/build.gradle`, `google-services.json` -> `masterhrms-ab50b`)

---

## 1. Gradle, Manifest & Signing Configuration Status

| Setting / Artifact | Audited Configuration | Status & Notes |
| :--- | :--- | :--- |
| Application ID & Version | `applicationId 'com.masterhrms.app'`, `versionCode 7`, `versionName "2.0.6"`, `targetSdkVersion 35` | Matches `app.json` (`2.0.6`) and `google-services.json`. |
| **Release Signing (`build.gradle`)** | **Updated in Phase 25:** `signingConfigs.release` reads `MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_KEY_PASSWORD` from Gradle properties or env vars; `MHRMS_REQUIRE_RELEASE_SIGNING=true` fails closed if missing. | No keystore passwords or `.jks`/`.keystore` secrets committed in Git (only `debug.keystore` exists locally for dev). |
| ProGuard / R8 | `android.enableMinifyInReleaseBuilds=true`, `android.enableShrinkResourcesInReleaseBuilds=true`; custom keep rules in `android/app/proguard-rules.pro` (`reanimated`, `org.webrtc`, `WebRTCModule`, `incallmanager`, `com.masterhrms.app`, `NotificationCompat`). | Verified (`-keep class` rules present). |
| Architecture & Packaging (`gradle.properties`) | `newArchEnabled=true`, `hermesEnabled=true`, `edgeToEdgeEnabled=true`, `expo.useLegacyPackaging=true`, `expo.gif.enabled=false`, `reactNativeArchitectures=arm64-v8a` (`39.44 MB` APK). | For Google Play Store `.aab`, override `-PreactNativeArchitectures=arm64-v8a,armeabi-v7a` (or Play App Signing multi-ABI AAB). |
| Debug/Dev Flag Notice (`gradle.properties`) | `EX_DEV_CLIENT_NETWORK_INSPECTOR=true` set globally in `gradle.properties`. | Dev-client inspector is dev-client scoped; recommend setting `EX_DEV_CLIENT_NETWORK_INSPECTOR=false` when building production Play Store binaries. |
| Manifest Backup Rules | `android:allowBackup="true"` with `@xml/secure_store_backup_rules` & `@xml/secure_store_data_extraction_rules`. Note: `android.permission.SYSTEM_ALERT_WINDOW` is declared. | Verify Google Play Data Safety / overlay justification if `SYSTEM_ALERT_WINDOW` is retained for PiP/call overlays. |
| Deep Links & Push Services | `<data android:scheme="masterhrms"/>` on `MainActivity` (`singleTask`); FCM `IncomingCallFirebaseService`, `CallForegroundService`, `MediaProjectionService`, `NotificationActionReceiver`. | Verified in `AndroidManifest.xml` & `Pixel_10a` `dumpsys`. |
| **API Environment Enforcement** | `PRODUCTION_API_ORIGIN = "https://www.masterhrms.com"`; runtime `setRuntimeApiOrigin` updated in Phase 25 to block `http://` and private LAN IPs when `EXPO_PUBLIC_APP_ENV=production`. | Verified in `mobile-app/services/env.ts`, `workspace-config.tsx`, `login.tsx`. |

---

## 2. Production Release Build Commands (No Secrets Logged)

Set signing credentials securely in CI/local shell (never commit):
- `MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_KEY_PASSWORD`, `MHRMS_REQUIRE_RELEASE_SIGNING=true`
- `EXPO_PUBLIC_APP_ENV=production`, `EXPO_PUBLIC_API_BASE_URL=https://www.masterhrms.com`

**Local Signed Release APK (direct/enterprise sideloading):**
```powershell
cd mobile-app/android
./gradlew assembleRelease -PMHRMS_REQUIRE_RELEASE_SIGNING=true
```

**Play Store Signed Android App Bundle (.aab, arm64 + armv7):**
```powershell
cd mobile-app/android
./gradlew bundleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a -PMHRMS_REQUIRE_RELEASE_SIGNING=true
```

**Verify APK / AAB Signature (without modifying stores):**
```powershell
& "$env:ANDROID_HOME\build-tools\<version>\apksigner.bat" verify --verbose --print-certs android\app\build\outputs\apk\release\app-release.apk
```
