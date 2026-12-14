# MASTERHRMS Phase 25 — Project Release Readiness Audit

**Date:** 2026-12-14  
**Branch / Base Commit:** `main` (`3395ee98`) with local uncommitted Phase 22–25 worktree changes preserved (`no git push / no remote deploy executed`).

---

## 1. Phase 24 Baseline Comparison

| Dimension | Phase 24 Baseline | Phase 25 Release Audit Finding |
| :--- | :--- | :--- |
| Mobile routes & modules | `110` route files, `30` HR modules, `28` ESS modules | Unchanged & verified (`mobile-app/app/**/*.tsx`) |
| Reconciled web entries | `232` HR + `106` Employee (`335` unique URLs, `70` unique widgets) | Verified across `validate_routes_integrity.cjs` (`741` pages, `759` nav targets, `0` dead) |
| Mobile TypeScript & bundle | `0` TS errors; `2,085` Expo Web modules | Verified (`tsconfig` + `expo export`) |
| Server Vitest suite | `409/409` (`52/52` files) | Extended in Phase 25 with HTTPS override & Gradle signing assertions (`14` tests in `phase24-mobile-e2e-certification.test.ts`) |
| Android release APK on disk | Pre-Phase 24 build (`14-Dec-26 5:59:10 PM`, `39.44 MB`) | **Release Blocker:** Stale relative to Phase 24/25 fixes; must rebuild signed release APK/AAB |
| iOS build & Simulator | Blocked on Windows (`macOS/Xcode` unavailable) | `mobile-app/ios/` native directory does not exist yet; requires `expo prebuild --platform ios` + Xcode on macOS |

---

## 2. Stack & Version Inventory (Inspected)

| Component | Package / Version | Compatibility Notes |
| :--- | :--- | :--- |
| Expo SDK / Router | `expo ~58.1.2`, `expo-router ~58.0.33` | Aligned across `expo-* ~58.x` modules |
| React / React Native | `react 19.3.0`, `react-native 0.88.1`, `react-native-reanimated 4.7.1`, `react-native-worklets 0.13.0` | New Architecture (`newArchEnabled=true`), Hermes (`hermesEnabled=true`) |
| App Version & IDs | `version: "2.0.6"`, `versionCode: 7`, ID `com.masterhrms.app` | Matches `app.json`, `build.gradle`, `google-services.json`, `GoogleService-Info.plist` (`masterhrms-ab50b`) |
| Web CMS (`Next.js`) | `next 16.1.6`, `react ^19.2.0` | `.next` build exists; `vercel.json` region `bom1` |
| Backend (`Express` / `Prisma`) | `express ^4.19.2`, `prisma ^5.19.1`, Node `24.x` | `prisma validate` exits `0`; `dist/index.js` compiled |
| Dependency Advisories (`npm audit --omit=dev --audit-level=high`) | Server: `18` (`9` moderate, `8` high, `1` critical — incl. `cross-spawn`, `ws`, `multer`, `body-parser`, `zod`, `unzipper`); CMS: `14` (`6` moderate, `7` high, `1` critical — incl. `next <=16.4.4`, `sharp`, `postcss`, `dompurify`, `ws`); Mobile: `9` (`7` moderate, `2` high — `css-what`, `minimatch`, `ws`) | Flagged as Medium/High release backlog; avoid blind `--force` major bumps without compatibility regression testing |

---

## 3. Release Blockers Identified & Action Taken

1. **`REL-BLK-01` (Fixed in Phase 25):** `mobile-app/android/app/build.gradle` hardcoded `signingConfig signingConfigs.debug` on `buildTypes.release`. Updated to read `MYAPP_UPLOAD_*` Gradle properties / environment variables with optional `MHRMS_REQUIRE_RELEASE_SIGNING=true` fail-closed guard.
2. **`REL-BLK-02` (Fixed in Phase 25):** `mobile-app/services/env.ts`, `mobile-app/app/sheets/workspace-config.tsx`, and `mobile-app/app/auth/login.tsx` allowed saving cleartext `http://` runtime API overrides even in `production` builds. Restricted `isAllowedRuntimeApiOrigin()` in `production` to public `https://` URLs only.
3. **`REL-BLK-03` (Open Operational Gate):** Stale `app-release.apk` (`5:59:10 PM`) on disk must be rebuilt with an upload/release keystore and tested interactively on Android; iOS `ios/` prebuild, provisioning, and Simulator/device QA remain blocked until executed on macOS/Xcode.
4. **`REL-BLK-04` (Open Production Env Gate):** All 7 fail-closed encryption keys (`JWT_SECRET`, `AI_ENCRYPTION_KEY`, `SETTINGS_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `CONNECTOR_ENCRYPTION_KEY`, `STORAGE_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET`) + R2/Pusher/Turnstile/FCM credentials must be populated in production hosting (`server` refuses to boot in `NODE_ENV=production` if mandatory secrets fail `validateStartupCryptoConfig()`).
