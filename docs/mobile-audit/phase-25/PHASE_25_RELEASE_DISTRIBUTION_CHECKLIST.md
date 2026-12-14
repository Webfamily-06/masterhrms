# MASTERHRMS Phase 25 — Release Build & Distribution Checklist

**Date:** 2026-12-14  
**Governance Notice:** No binaries uploaded to Google Play Console or Apple App Store; local release preparation only.

---

## 1. Android Distribution Checklist (Direct APK & Google Play AAB)

- [ ] Set production build environment (`EXPO_PUBLIC_APP_ENV=production`, `EXPO_PUBLIC_API_BASE_URL=https://www.masterhrms.com`).
- [ ] Provision production upload keystore safely outside Git (`MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_KEY_PASSWORD`, `MHRMS_REQUIRE_RELEASE_SIGNING=true`).
- [ ] Set `EX_DEV_CLIENT_NETWORK_INSPECTOR=false` in `android/gradle.properties` for final store builds and confirm Play Store disclosure for `SYSTEM_ALERT_WINDOW` (or remove if unused).
- [ ] Verify package/version alignment: `com.masterhrms.app`, `versionName "2.0.6"`, monotonically incremented `versionCode` (`>= 7`).
- [ ] Build signed APK (`./gradlew assembleRelease -PMHRMS_REQUIRE_RELEASE_SIGNING=true`) and/or multi-ABI Play Store AAB (`./gradlew bundleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a -PMHRMS_REQUIRE_RELEASE_SIGNING=true`, or `eas build --platform android --profile production-aab`).
- [ ] Verify signature via `apksigner verify --verbose --print-certs` (confirm upload key, **not** `androiddebugkey`).
- [ ] Test clean install AND upgrade over `v2.0.6` (`versionCode 7`) on physical Android device (`adb install -r`) checking zero crash and preserved data migration.
- [ ] Complete all tests in `PHASE_25_ANDROID_MANUAL_DEVICE_CHECKLIST.md` (`AND-AUTH-01` .. `AND-NAT-11`).
- [ ] Finalize Play Store Data Safety form (location, camera, biometrics, notifications, file uploads), release notes, and staged rollout track (`Internal Testing -> Closed Testing -> Production`).

---

## 2. iOS Distribution Checklist (App Store Connect / TestFlight — Blocked on macOS/Xcode)

- [ ] Provision Apple Developer Team access, App ID `com.masterhrms.app` + Live Activity Widget Extension App ID, and Production Push Notification APNs `.p8` key in Firebase (`masterhrms-ab50b`).
- [ ] Execute `npx expo prebuild --platform ios --clean` & `pod install` on macOS with Xcode 16+.
- [ ] Configure Distribution Certificate & App Store Provisioning Profile (never auto-commit `.p12`/`.mobileprovision`).
- [ ] Enable Capabilities: Push Notifications (`aps-environment = production`), Background Modes (`audio`, `voip`, `remote-notification`), Face ID usage string (`NSFaceIDUsageDescription`), and Live Activities (`NSSupportsLiveActivities`).
- [ ] Build Release Archive (`xcodebuild archive` / `eas build --platform ios --profile production`), verify code signing, and upload to TestFlight **only after** Simulator + physical iPhone verification passes.
- [ ] Complete App Store Connect privacy disclosures, screenshots, reviewer demo notes (plus non-Super-Admin demo tenant credentials), and TestFlight regression sign-off.
