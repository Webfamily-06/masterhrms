# MasterHRMS — Cross-Platform Common Flows iOS QA Matrix

**Bundle ID:** `com.masterhrms.app` (`mobile-app/app.json`, v2.0.6, `userInterfaceStyle: "automatic"`)  
**Compile Verification:** `cd mobile-app && npm run typecheck` → **PASS (0 errors)**  
**Native iOS 26+ Liquid Glass Compliance:** `formSheet` (`sheets/bug-report`, `sheets/broadcast-popup`), `AppSymbol` (`expo-symbols`), `useAppTheme()`, `borderCurve: 'continuous'`, `expo-haptics`, `<EmptyState />` animated SVG slots — zero `<Modal>`, zero `Alert.alert`.

| Flow | Expected Result | Actual Result | API Result | Recovery Result | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| App Store Redirect & Store Unavailable | Opens configured iOS App Store URL; transitions to `store_unavailable` if `canOpenURL` fails | Implemented in `openPlatformStore()` | `200` (`/public/version-policy?platform=ios`) | Retry Store Redirect | **PASS (API/Logic); Physical iPhone PENDING** | `version-controller.ts` |
| Super Admin iOS Block | Rejects Super Admin on iOS with `403 SUPER_ADMIN_MOBILE_ACCESS_DENIED` | Verified empirically | `403` | Sign in with Employee/HR account or open Web Console | **PASS** | `CF-04` (`super-ios=403`) |
| Bug Report Native `formSheet` | Native sheet with grabber, safe diagnostics, `BUG-...` ref ID | Implemented in `app/sheets/bug-report.tsx` | `201` | Inline error + haptic feedback | **PASS (Typecheck/API); Physical iPhone PENDING** | `CF-05` |
| iOS Permissions (Notifications, Camera, Photos, Location, Mic, Face ID) + Open Settings | Native iOS prompts using `Info.plist` usage descriptions + `Linking.openSettings()` | Configured in `app.json` + `permissions.ts` + `app/permissions.tsx` | N/A | Open Settings + AppState resume refresh | **BLOCKED (Windows host — no macOS/Xcode/iOS Simulator or physical iPhone)** | Honest environment disclosure |
| Face ID Resume Lock | Locks after 30s in background (`AppState`) | Verified in `app/_layout.tsx` | N/A | Biometric unlock or password fallback | **BLOCKED (Physical iOS hardware required)** | `app/_layout.tsx:66-84` |
