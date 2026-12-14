# MASTERHRMS Phase 24 — Native Device & Capability Test Report

**Date:** 2026-12-14  
**Host OS:** Windows (`x64`) with Android SDK (`C:\Users\TSV Global Solutions\AppData\Local\Android\Sdk`) and `Pixel_10a` AVD (`WHPX 10.0.26300`).

---

## 1. Environment Availability Matrix

| Target / Capability | Tool / Environment Observed | Verification Status | Notes |
| :--- | :--- | :--- | :--- |
| **Android Emulator (`Pixel_10a`)** | `emulator.exe` (`emulator-5554`), `adb.exe`, `app-release.apk` (`com.masterhrms.app/.MainActivity`) | **Emulator verified (native shell)** | Launched cleanly (`PID 5095`); `adb reverse tcp:4000` & `tcp:8081` active; zero app crashes in `logcat *:E` (only unrelated system `android.hardware.uwb-service` UWB HAL panic logged) |
| **Declared Android Permissions** | `dumpsys package com.masterhrms.app` | **Emulator verified (30 permissions)** | Verified `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `USE_BIOMETRIC`, `POST_NOTIFICATIONS`, `POST_PROMOTED_NOTIFICATIONS`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`, `INTERNET`, `VIBRATE`, `READ_MEDIA_*` |
| **Android Visual UI & Deep Link** | `screencap` pulls `p24_screen.png`, `p24_step2.png`, `p24_login.png` | **Emulator verified** | Confirmed onboarding screen ("Live Shift & Workforce Insights"), `Skip` -> `/hr/payroll/runs` pre-Phase 24 leak reproduction (`p24_step2.png`), and clean `masterhrms://auth/login` render (`p24_login.png`) |
| **Expo Web Bundle Compilation** | `npx expo export --platform web` | **Automated test verified** | Bundled `2,085` modules cleanly after all Phase 24 fixes (`scratch/expo-web-dist`) |
| **Post-Phase 24 APK Rebuild** | Gradle release APK on disk (`5:59 PM`) predates Phase 24 edits | **Not tested on APK yet** | Code fixes verified in TS (`tsc --noEmit`), Vitest, and Expo Web (`2,085` modules); fresh Gradle release APK rebuild needed before final device sign-off |
| **iOS Simulator / Xcode** | Windows host OS | **Blocked (`macOS/Xcode required`)** | No macOS/Xcode toolchain available on Windows workstation |
| **Native KeyStore / Biometrics / GPS / Camera Runtime** | `services/storage.ts` (`DEF-24-01`) + `smart-punch-panel.tsx` | **Partially verified (`Vitest` mock + manifest)** | Fail-closed SecureStore chunking verified via Vitest mock; physical GPS geofence, runtime OS permission prompts (granted/denied/revoked), and camera capture require interactive physical device run |
