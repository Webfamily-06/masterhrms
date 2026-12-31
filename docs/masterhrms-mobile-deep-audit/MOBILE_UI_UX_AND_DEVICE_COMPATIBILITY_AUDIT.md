# MasterHRMS — Mobile UI/UX, Accessibility & Device Compatibility Audit

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Platform Stack:** Expo SDK `58` (`expo@^58.1.4`), React Native `0.88.2`, React `19.3.0`, Expo Router `~58.1.1`, Reanimated `4.7.1`, Worklets `0.13.3`, `@expo/ui@~58.2.0`, `@shopify/react-native-skia@^2.14.0`, `react-native-webrtc@^155.0.2`.
- **Mandatory MasterHRMS UX/A11y Standards Audited Against:** 44pt/44px minimum tap targets, ≥16px body/input text, ≥4.5:1 text contrast, ≤7 items per ungrouped section, zero fake/fabricated metrics, 12-hour AM/PM time format, INR (`₹`) currency consistency, Dark/Light mode parity, iOS + Android + Expo Web parity.

---

## 1. Platform & Native Compatibility Audit (iOS vs. Android vs. Expo Web)

| # | Platform Area | iOS Status | Android Status | Expo Web Status | Verified Defect / Compatibility Risk | Severity |
|---|---|---|---|---|---|---|
| 1 | **Expo SDK 58 FileSystem & FormData** | **BROKEN** | **BROKEN** | Works | (a) `utils/attachment-picker.ts:2,31` imports `expo-file-system` (not `/legacy`) and calls `readAsStringAsync(..., { encoding: 'base64' })`, crashing on SDK 58 native; (b) `sheets/bug-report.tsx:76-82` uses raw `fetch()` + RN FormData instead of `apiUpload()` (`FileSystem.uploadAsync`), crashing screenshot upload on iOS/Android | **P0** |
| 2 | **iOS VoIP / CallKit & Background Modes** | **APP STORE BLOCKER** | N/A | N/A | `app.json:34` declares `"voip"` in `ios.infoPlist.UIBackgroundModes` with **ZERO CallKit / PushKit library or Swift implementation** — Apple App Review rejects unused `voip` background modes, and locked iOS devices do not ring natively | **P0** |
| 3 | **Android Native Live Alerts, CallStyle & Chat Bubbles** | ActivityKit Swift plugin complete (`6` files) | **BROKEN / MISSING KOTLIN** | JS Fallback | `plugins/withDynamicIslandLiveActivity.js:46-73` registers `.ChatBubbleActivity` & `.NotificationActionReceiver` in `AndroidManifest.xml`, and TS bridges call `NativeModules.MasterHrmsLiveActivity` / `MasterHrmsCallNative`, **yet ZERO Kotlin/Java classes exist** under `android/app/src/main/java/com/masterhrms/app/`! Ongoing Android call notif returns early (no-op) | **P0** |
| 4 | **Native OAuth Session Callback** | **BROKEN** | **BROKEN** | Works | `auth/login.tsx:321-330` passes `https://apiBase` instead of `masterhrms://` (`app.json:9`) to `WebBrowser.openAuthSessionAsync`, trapping native OAuth in the browser | **P0** |
| 5 | **Background GPS & Native Map SDK** | **MISSING** | **MISSING** | Partial (`iframe` in chat only) | `package.json` has zero map SDK & zero `expo-task-manager`; `app.json` omits `NSLocationAlwaysAndWhenInUseUsageDescription`, `UIBackgroundModes: ["location"]`, `ACCESS_BACKGROUND_LOCATION`, and `FOREGROUND_SERVICE_LOCATION` | **P1** |
| 6 | **Cross-Platform Voice Note Codec** | **CRASHES** | Plays Opus | Records WebM | Web records `audio/webm;codecs=opus`; `voice-note-controls.tsx:807` hardcodes `.m4a` extension and feeds WebM bytes to iOS `AVPlayer` -> fails to play | **P1** |
| 7 | **iOS `otpauth://` URL Scheme** | **BROKEN** | Works | Works | `app.json:16-24` `LSApplicationQueriesSchemes` omits `"otpauth"`, breaking `"Open Authenticator App"` (`Linking.canOpenURL`) in `sheets/two-factor-auth.tsx` on iOS | **P2** |
| 8 | **Android Manifest Backup Security** | Safe (`SecureStore` device-only) | **RISK** | N/A | `mobile-app/android/app/src/main/AndroidManifest.xml:42` sets `android:allowBackup="true"` — unencrypted `AsyncStorage` caches (profiles, offline punches, chat metadata) remain cloud-backup eligible (`SEC-MED-09`) | **P1** |
| 9 | **EAS Project ID & Direct APNs Push** | **FRAGILE** | Works (FCM) | N/A | `app.json` lacks `extra.eas.projectId` (`push-notifications.ts:154`); iOS fallback `tokenType: 'apns'` unconditionally fails on server (`native-push-dispatcher.service.ts:235-248`) | **P1** |
| 10 | **Skia Static Import on Expo Web** | Works | Works | **BUNDLE RISK** | `components/charts/mobile-pay-trend-chart.tsx:3-7` statically imports `@shopify/react-native-skia` modules with zero `.web.tsx` split and no `LoadSkiaWeb` init in `_layout.tsx` | **P1** |
| 11 | **Keyboard Avoidance on Android** | Works (`padding`) | **PARTIAL** | N/A | `app/(tabs)/copilot/index.tsx:248` passes `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`, leaving input bar vulnerable to keyboard overlap on Android devices where window resize lags | **P3** |
| 12 | **System Appearance Reset** | **BUG** | **BUG** | Works | `app/_layout.tsx:288` calls `Appearance.setColorScheme('auto')` — React Native expects `null`/`undefined` to restore system theme | **P3** |
| 13 | **Web Biometric Preview Mock** | Real Face ID / Touch ID | Real BiometricPrompt | Mocked | `services/biometric.ts:46,102` returns synthetic `supported: true, enrolled: true` & auto-succeeds on Web preview (document clearly; never treat Web preview as biometric QA) | **P3** |

---

## 2. UI/UX, Accessibility & Visual Integrity Defects (Verified `file:line`)

### A. Modal Traps & Broken Navigation Ergonomics
1. **iOS Notification Detail `<Modal>` Trap (`reanimated-notifications-center.tsx:1544-1620`, `bottom-sheet-frame.tsx:155-204`):** Zero close button and non-pressable backdrop on iOS (`P0`).
2. **Android/Web `BroadcastPopupSheet` Ghost Overlay (`broadcast-popup.tsx:176-184`):** Backdrop tap slides sheet off-screen without dismissing `transparentModal` (`P0`).
3. **`DynamicIslandHost` Unclosable Capsule (`DynamicIslandHost.tsx:333-402`):** Floating top overlay has no `X` or swipe-to-dismiss (`P1`).
4. **Hidden `"Saved"` Tab vs. `"More"` Tab Gesture Mismatch (`app/(tabs)/saved/index.tsx` vs `liquid-glass-tab-bar.tsx:1044`):** Gesture #1 guide tells users to drop onto the `"Saved tab"` (which is hidden via `href: null`), while the hit-rect is attached to the `"More"` (`profile`) tab (`P3`).
5. **Non-Tappable Rows Expected to Open Details:**
   - `app/apps/sales.tsx`: `SaleRow` cannot be tapped to view order details/payments/receipt.
   - `app/sheets/task-detail.tsx:542`: `Attached Files` rows cannot be tapped to preview/download.
   - `app/hr/payroll/final-pay.tsx:815-840`: Statutory Exit Pack rows cannot be tapped to download.
   - `app/(tabs)/pay/index.tsx:546`: Tapping a specific payslip routes to `/ess/payroll` list instead of `/ess/payslip/${id}`.

### B. Tap Target Violations (< 44pt / 44px Rule #1)
Verified sub-44px interactive targets across `16` locations:
- `app/(tabs)/home/index.tsx:659` (`obsidianArrowCircle` `38×38`)
- `app/(tabs)/attendance/index.tsx` (`rangePill`, `gpsMiniPill`)
- `app/auth/otp.tsx:402` (`changeBtn`), `app/auth/forgot-password.tsx:911,926` (`secondaryPill`, `footerLinkBtn`)
- `app/apps/calendar.tsx:975` (`todayBtn`), `app/apps/projects/[id].tsx` (`pillTabItem` `40px`), `app/apps/tasks.tsx` (`doneTogglePill` `34px`, `bucketPillItem` `42px`)
- `app/sheets/my-profile.tsx:888` (`cameraBadgeBtn` `30×30`), `app/sheets/qr-badge.tsx` (`flipBtn` `42px`), `app/sheets/task-detail.tsx` (`mentionRow` `40px`)
- `app/sheets/calendar-event-detail.tsx` (`rsvpBtn`, `permPill`), `app/sheets/calendar-event-form.tsx` (`chip`, `segmentPill`), `app/sheets/bank-top-up.tsx` (preset/schedule chips), `app/sheets/company-setup.tsx` (`selectorPill`), `app/sheets/create-project.tsx:330` (`chip`), `app/sheets/date-picker.tsx` (`todayPill`), `app/sheets/time-picker.tsx` (`presetChip`).

### C. Typography (< 16px Body/Input Rule #2) & Grouping (> 7 Items Rule #5)
- **Inputs/Body < 16px:** `app/onboarding.tsx:354` (`descText` `14px`), `app/alumni.tsx:646` (`textInput` `15px`), `app/one-on-ones.tsx:671` (`inlineInput` `15px`), `app/permissions.tsx` (subtext `11.5–13px`).
- **Ungrouped > 7 Items:** `app/(tabs)/profile/index.tsx` (`App & Security` section renders **9** stacked rows without sub-grouping).
- **2-Column Overflow:** `app/apps/leads.tsx` 2-column grid overflows 6 action buttons horizontally; `app/apps/tickets.tsx` 2-column grid is tight for swipe gestures.

### D. Dark-Mode Contrast & Hardcoded Light Surfaces (Rule #6)
- `app/system-status.tsx:251,332-343`: `otterHeroCard` hardcodes `backgroundColor: '#FFFFFF'` while body text uses `theme.textSecondary` -> unreadable light-gray-on-white in Dark Mode.
- `app/permissions.tsx:837-895`: `allowedPill`, `settingsPill`, `naPill`, `feedbackBanner` hardcode light hex backgrounds.
- `app/(tabs)/attendance/index.tsx:612`: `modeChip` hardcodes white light background.
- `app/+not-found.tsx`: Hardcodes light `#F0C968` / `#FFFFFF`.
- *(Positive Note)* Commit `c91248da` resolved the prior `BrandColors.indigo` contrast failure (`#047857` now meets WCAG AA ≥4.5:1; `mobile-contracts.test.mjs` passes `100%`).

### E. Fabricated Metrics & Deceptive UI States (Integrity Violations)
1. `app/talento/attendance-status.tsx:43-65`: Stamps arbitrary attendance status badges onto first 12 directory employees.
2. `app/(tabs)/attendance/index.tsx:531-533`: Hardcodes `CircularProgress` to `0.72` (checked in) / `0.14` (not checked in).
3. `components/hr/operations-panels.tsx:2698,2882`: Fabricates `"OCR 96% Match"` whenever a receipt URL exists and `"2/3 Paid"` on approved EWA advances.
4. `app/hr/employees/[id].tsx:321-323,413-429`: Fabricates `0.96x` compa-ratio band and `72%/28%` pay bars.
5. `app/hr/organization/org-chart.tsx:214-224`: Fabricates `62%/16%/22%` pay mix.
6. `components/hr/talent-org-panels.tsx:1255`: Defaults Avg Attendance Rate to hardcoded `94%`.
7. `app/hr/payroll/runs/index.tsx:242,251`: Falls back to hardcoded `deductions * 0.58` and `gross * 0.12` on non-current fiscal years.
8. `app/hr/payroll/statutory.tsx:66-107`: Uses static `PROGRAM_SPLIT_META` ratios instead of backend company/employee split figures.
9. `app/hr/payroll/off-cycle.tsx:128`: Defaults employees with missing salary to hardcoded `₹45,000`.
10. `app/apps/projects/[id].tsx:329`: Displays fake `Lead`/`PM` avatars when member array is empty.

### F. Localization & Currency Consistency
- **Localization (`6` Languages — `en`, `ta`, `hi`, `ml`, `te`, `kn`):** `cb5-mobile-localization.test.mjs` verifies 100% key parity across locale bundles, though many newer screens (`hr/payroll/*`, `copilot`, `projects/[id]`) still render inline English strings rather than `t(...)` keys.
- **Currency (`INR ₹`):** Consistently formatted in `INR (₹)` across payroll/expense/sales screens; minor hardcoded `'INR'` / `'₹'` literals remain in `search/index.tsx:366`, `apps/projects.tsx`, `sheets/add-employee.tsx`, `sheets/bank-top-up.tsx`, and `sheets/create-order.tsx` rather than reading tenant currency config.
