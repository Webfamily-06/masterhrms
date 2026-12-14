# MASTERHRMS Phase 25 — iOS Release Readiness

**Date:** 2026-12-14  
**Status:** **`BLOCKED — macOS / Xcode Toolchain Unavailable on Windows Host`**

---

## 1. Inspected iOS Metadata (`mobile-app/app.json` & `GoogleService-Info.plist`)

| Item | Audited Value / Source | Status |
| :--- | :--- | :--- |
| Bundle Identifier | `com.masterhrms.app` (`app.json` + `GoogleService-Info.plist`) | Source-code verified |
| Version | `2.0.6` (`supportsTablet: true`, `scheme: "masterhrms"`) | Source-code verified |
| Firebase Project (`GoogleService-Info.plist`) | `masterhrms-ab50b` | Source-code verified |
| Native Directory (`mobile-app/ios/`) | **Not prebuilt locally** (Windows host) | Missing — requires `npx expo prebuild --platform ios` on macOS or EAS Cloud Build |
| Required Privacy Usage Descriptions (`Info.plist`) | `NSFaceIDUsageDescription`, `NSLocationWhenInUseUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSPhotoLibraryAddUsageDescription`, `NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription` | Configured in `app.json` |
| Background Modes | `audio`, `voip`, `remote-notification` | Configured in `app.json` |
| Native Plugins | `expo-router`, `expo-splash-screen`, `expo-secure-store`, `expo-image`, `expo-local-authentication`, `expo-location`, `expo-camera`, `expo-notifications`, `expo-media-library`, `expo-audio`, `expo-image-picker`, `expo-document-picker`, `expo-sharing`, `expo-video`, `expo-speech-recognition`, `@config-plugins/react-native-webrtc`, `./plugins/withDynamicIslandLiveActivity` | Declared in `app.json` |

---

## 2. iOS Signing, Entitlements & macOS Build Requirements (Not Executed)

To complete iOS release certification, execute on **macOS with Xcode 16+ & CocoaPods** (or EAS Build):
1. Apple Developer Program Team ID, App ID `com.masterhrms.app`, plus secondary Live Activity Widget Extension App ID (`com.masterhrms.app.*` required by `./plugins/withDynamicIslandLiveActivity`), Associated Domains (if Universal Links are enabled), Push Notifications (`aps-environment = production`), and Background Modes entitlements.
2. Upload/configure APNs Authentication Key (`.p8`) in Firebase Console (`masterhrms-ab50b`) for remote notifications & VoIP/CallKit push delivery.
3. Run `npx expo prebuild --platform ios --clean`, `pod install`, archive via Xcode (`Release`), run iOS Simulator & TestFlight physical-device certification covering Face ID (`expo-local-authentication`), Keychain `SecureStore`, Live Activity Dynamic Island widget extension, camera/location prompts, WebRTC calls, and deep links.

*Note: No iOS build or runtime test is claimed as passed in Phase 25.*
