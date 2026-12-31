# MasterHRMS — Mobile Implementation Priority Roadmap

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Governance:** **AUDIT & PLANNING PHASE ONLY — ZERO source code modified.** Execution of any wave below requires explicit user approval (and separate DB migration authorization where noted).
- **Consolidated Scope:** **60 tracked technical/functional gaps** in [MOBILE_GAP_REGISTER.csv](MOBILE_GAP_REGISTER.csv) (`21` P0, `23` P1, `13` P2, `3` P3) **+ 12 net-new user-feedback-sourced opportunities (`UF-001`–`UF-012`)** from [USER_FEEDBACK_BASED_IMPLEMENTATION_ROADMAP.md](user-feedback-intelligence/USER_FEEDBACK_BASED_IMPLEMENTATION_ROADMAP.md) (`5` P1, `6` P2, `1` P3; zero duplication of `GAP-M001..GAP-M060`), grouped into **6 dependency-ordered execution waves**.

---

## Wave 0 — Emergency P0 Hotfixes: Security, Data Loss, Unclosable Alerts & 100% Crashing APIs
**Target:** Eliminate every production blocker, security vulnerability, silent data-loss defect, and guaranteed HTTP 400/403/404 crash.
**Estimated Effort:** 5–7 engineering days | **Schema Migration Needed:** None (`0` DDL changes)

| Workstream | Gap IDs | Layers | Exact Scope & Dependencies |
|---|---|---|---|
| **0.1 Live Alerts Unclosable Fixes (All 7 Root Causes)** | `GAP-M001`, `GAP-M002`, `GAP-M003`, `GAP-M004`, `GAP-M022`, `GAP-M023` | Mobile + Backend + Web | Fix iOS `<Modal>` close header & Pressable backdrop (`reanimated-notifications-center.tsx`); fix `BroadcastPopupSheet` `disableBackdropDismiss`, iOS swipe store cleanup & cold-start fallback; fix `global-notification.service.ts:959,975` acknowledged banner filter; decouple aggregate updates from content `updatedAt` (`global-notification-queue.service.ts:869`); persist legacy broadcast dismissals; add `X`/swipe dismiss to `DynamicIslandHost`. |
| **0.2 Offline Punch Data Loss & Core Policy Enforcement** | `GAP-M005`, `GAP-M007`, `GAP-M019` (+ `UF-005` kickoff) | Backend + Mobile | Wire `POST /api/v1/mobile/sync-offline-punches` through `AttendanceService.recordPunch` / `executeSmartPunch` idempotently (`clientRequestId`); update `_layout.tsx:272-277` to use `reconcileOfflinePunchSyncV2`; add bounded `10s` punch timeout -> offline queue handoff & Wi-Fi↔cellular recovery (`UF-005`); fix `attendance.service.ts:775-789` (`AttendanceIpGroup`, `QrCodeGroup.isActive`/`secretSeed`, unified QR format) and remove Mumbai hardcoded coords (`attendance.routes.ts:478`); fix `talento/attendance-status.tsx` directory fabrication & missing filters. |
| **0.3 Field Ops 5 Horizontal IDORs** | `GAP-M006` | Backend | Scope `GET /field-ops/{tasks,journey-plans,collections,sales-targets}` to `req.employeeId` for non-managers; verify task ownership on `PATCH /tasks/:id/status`; align `requireAddon("smart-attendance")`. |
| **0.4 Five 100%-Failing Mobile API Contracts & SDK 58 Crashes** | `GAP-M011`, `GAP-M012`, `GAP-M013`, `GAP-M014`, `GAP-M016`, `GAP-M017`, `GAP-M018` | Mobile + Backend | Fix payloads for ESS Asset Request (`categoryName`/`itemName`/`purpose`), ESS Document Request (`purpose`), ESS Suggestion Box (`categoryId` + entitlement gate), HR Plant Visitor (`phone`/`purpose` + `onError`); add `POST /api/projects/:id/email-update`; switch `bug-report.tsx` to `apiUpload()`; fix `utils/attachment-picker.ts` Expo SDK 58 `expo-file-system/legacy` crash. |
| **0.5 Native OAuth Trap, Login Hygiene, Recruitment Stub & App Store Triage** | `GAP-M015`, `GAP-M020`, `GAP-M021` (triage), `UF-001` | Mobile + Backend | Fix `auth/login.tsx` native OAuth redirect (`masterhrms://`) + Super Admin guard + phone biometric email; add input whitespace auto-trim, SMS OTP auto-fill, server `Date` clock-skew banner & 1-tap "Reset Session & Retry" diagnostic (`UF-001`); wire `HrRecruitmentPanel` candidate stage advance to real `PATCH` API; remove dead Android manifest classes & gate/remove iOS `voip` declaration until Wave 2 CallKit ships (preventing immediate App Store rejection). |

---

## Wave 1 — Selfie AI Truthfulness, DPDP Consent & Core Attendance/Workflow Repairs
**Target:** Make Selfie AI compliant & non-spoofable (with honest gating until commercial PAD ships), fix HR/Manager workflow breaks, and eliminate all API contract & cache mismatches.
**Estimated Effort:** 7–10 engineering days | **Schema Migration Needed:** Additive `EmployeeFaceProfile.embeddingEncrypted` column (**requires explicit user/DB approval** before running)

| Workstream | Gap IDs | Layers | Exact Scope & Dependencies |
|---|---|---|---|
| **1.1 Selfie AI Mobile DPDP Consent, Live Camera & Backend Wiring** | `GAP-M008`, `GAP-M009` | Mobile + Backend + Web | Add Mobile DPDP Biometric Consent modal + `/v1/me/privacy/biometric-consent` API + withdrawal + fallback UI; replace `ImagePicker`/Gallery with live `<CameraView>` capture; route Attendance tab `Selfie AI` chip to `SmartPunchPanel`; fix `smart-attendance-engine.service.ts:158-211` prod replay & guard-bypass bugs; enforce DPDP consent on HR enroll + punch; erase stored photo on withdrawal; align `FACE_SERVICE_URL` env var; wire `HttpSelfHostedFaceProvider` (YuNet+SFace) once embedding column is approved; add `AuditService` logs & Web selfie review preview. |
| **1.2 Manager Lockout, Shift Swaps, Fair Geofencing, Daily Reports & Engagement/Lifecycle Bugs** | `GAP-M031`, `GAP-M032`, `GAP-M035`, `GAP-M036`, `GAP-M037`, `GAP-M041`, `UF-002` | Mobile + Backend | Allow `isManagerUser` on `/hr/timesheets`; fix `createMyShiftSwap` (`shiftDate`) + add ESS Shift Swap UI; add live `±Xm` GPS accuracy ring, configurable server-validated indoor tolerance buffer & 1-tap "Submit Exception with GPS Proof" (`UF-002`); migrate Daily Report to `/api/v1/me/attendance/daily-reports`; fix Attendance tab real ring progress, WFH mode & `submit-regularization` `?mode=overtime`/overnight math; fix `EssPeoplePanel` `kudosFeed` & `HrEngagementPanel` `_count.responses`/`rewardItem.title`; fix ESS resignation `lastWorkingDay` & warning appeal `Promise.allSettled`; fix Profile Logout offline-punch warning & `AndroidManifest` `allowBackup="false"`. |
| **1.3 HR Payroll Suite Contract & RBAC Hardening** | `GAP-M033`, `GAP-M034` | Mobile + Backend | Fix all 6 `paydesk-api.ts` query param mismatches; pass `activeCalendar.id` on Pay Calendar save; fix `getFinalPayList()` object parsing; remove fabricated `OCR 96%`, `2/3 Paid`, `0.58/0.12`, `₹45,000` fallbacks; fix masked `XXXX1234` bank-split overwrite + add `mobile-pay-trend-chart.web.tsx`; add shared `canAccessHrModule(user,'payroll')` guard to all 22 HR payroll screens. |
| **1.4 Realtime Web->Mobile Parity & Push Reliability** | `GAP-M024`, `GAP-M030`, `GAP-M042` | Mobile + Backend + Web | Bind `punch:new`, `notification:new`, `popup:new`, `announcement:published`, `settings.updated`, `field:sos:triggered` in `chat-realtime.ts` + full `leave:updated` cache keys; stop serverless Socket.IO 404 loop; emit cross-device `notification:read`/`dismissed`; add Pusher + Push + Acknowledge + 15s poll to Emergency SOS; queue ALL cold-start push taps until `authContextHydrated`; configure `extra.eas.projectId`; fix `clearAllMutation` & Web retail-alert `al.href`. |

---

## Wave 2 — Native Mobile Capabilities: Field Maps, Background Tracking, Chat Fidelity & Native VoIP/Live Alerts
**Target:** Close the core native mobile gaps (`F7`) where competitors (Pocket HRMS, Zimyo, Darwinbox, greytHR, HROne, Workday) outperform MasterHRMS.
**Estimated Effort:** 12–16 engineering days | **Dependencies:** Native prebuild (`expo prebuild`) + physical iOS & Android test devices

| Workstream | Gap IDs | Layers | Exact Scope & Dependencies |
|---|---|---|---|
| **2.1 Native Map SDK & Field Ops Visualization** | `GAP-M025`, `GAP-M026` | Mobile Native + Backend | Install `@maplibre/maplibre-react-native` (matching Web MapLibre GL) or `react-native-maps`; render live agent pins, beat route polylines, geofence circles & chat location pins natively on iOS/Android; add `LocationObject.mocked` + GPS accuracy enforcement; persist stable `SecureStore` device UUID; sum `FieldTelemetryLog` breadcrumbs for accurate travel distance & link to mileage claims. |
| **2.2 Privacy-First Background GPS Telemetry, Missed-Swipe Prevention & Offline Field Sync** | `GAP-M025`, `GAP-M026`, `UF-003`, `UF-004` | Mobile Native + Backend | Add `expo-task-manager`, `NSLocationAlwaysAndWhenInUseUsageDescription`, `UIBackgroundModes: ["location"]`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE_LOCATION`; default non-field roles to `WhenInUse` GPS, restrict background tracking strictly to active field-shift windows with visible `"Stops Automatically at Punch-Out"` privacy badge & adaptive battery-aware polling (`UF-003`); persist `accuracyM`/`speedKmh` on `/telemetry/batch` & emit `broadcastToTenant`; add offline queues for visits/tasks/collections/SOS; ship configurable pre/post-shift punch reminders, Home-Screen Quick-Punch Widget & app-icon quick actions (`UF-004`). |
| **2.3 Chat Cross-Platform Fidelity & Pagination Overhaul** | `GAP-M027`, `GAP-M028`, `GAP-M029`, `GAP-M050` | Mobile + Web + Backend | Migrate `[threadId].tsx` to `useInfiniteQuery` (preserve older pages + merge thread `res.seenBy` into messages + `scrollToIndex` search); unify `voiceNote.durationSeconds`/`duration` & transcode/record AAC/MP4 `.m4a` for iOS playback; replace fake Transcribe stub; align location payload + render `livePill` + URL parser; implement backend `expiresAt` cron for disappearing messages; toggleable Unarchive/Unrestrict; video frame thumbnails; Group Delete & Global Search button. |
| **2.4 Native iOS CallKit/PushKit & Android CallStyle / Live Activities** | `GAP-M021` | Mobile Native (Swift + Kotlin) | Implement Swift `PKPushRegistry` + `CXProvider` CallKit for locked-screen iOS calls; implement Kotlin `MasterHrmsCallNative` (CallStyle FSI, Foreground Call Service, PiP), `MasterHrmsLiveActivity` (Android 16 Promoted Live Alerts), `ChatBubbleActivity`, and `NotificationActionReceiver`. |

---

## Wave 3 — High-Value Functional Parity: Converting Read-Only / Incomplete Modules into End-to-End Workflows
**Target:** Upgrade `F3`/`F4` read-only and partial modules (`Performance`, `Training/LMS`, `Documents`, `Benefits`, `Expenses/Trips`, `Onboarding`, `Reports`, `Hybrid Mail`, `Roles`, `Helpdesk`, `Assets`, `CRM/Sales`).
**Estimated Effort:** 12–15 engineering days | **Dependencies:** Wave 0 & Wave 1 complete

| Workstream | Gap IDs | Layers | Exact Scope |
|---|---|---|---|
| **3.1 Performance, Training/LMS & Onboarding Write Flows** | `GAP-M038`, `GAP-M039`, `GAP-M040` | Mobile + Backend | Real authenticated WebView SCORM/article & `expo-video` player in `learning-plans.tsx` (remove blind `1.0` SCORM pass); wire ESS OKR check-ins, self-appraisals, 360° feedback; wire HR Performance, Training, Succession & per-proposal Compensation actions; connect `company-setup.tsx` Steps 3/5/6 to real CSV import, salary seeding & approver APIs; add `verifyHrPreboardingKyc`. |
| **3.2 Documents Viewer, Benefits, Expenses, Trips, Assets & Post-Exit Continuity** | `GAP-M045`, `GAP-M046`, `GAP-M047`, `GAP-M048`, `GAP-M052`, `GAP-M056`, `UF-006`, `UF-011` | Mobile + Backend | Wire HR Documents upload & letter fulfillment; add in-app authenticated PDF/document viewer for payslips, Form 16 & letters with 1-tap share & optional biometric salary blur (`UF-006`); wire ESS Benefits enroll/claim/FBP link; Receipt OCR auto-fill, claim edit/cancel, receipt preview, EMI schedule & HR remarks persistence; per-trip `TripExpenseItem` & HR Trip Reject/Exit Clearance; native QR asset scanner + HR assign/return; EWA eligibility reason & convenience fee display; connect notice-period (LWD) & read-only `/alumni` post-exit document retrieval (`UF-011`). |
| **3.3 Hybrid Mail, Reports, Roles, Profile, Helpdesk & Sales** | `GAP-M041`, `GAP-M049`, `GAP-M051`, `GAP-M053`, `GAP-M054`, `GAP-M055`, `GAP-M057` | Mobile | Wire `hr/settings/roles.tsx` to real DB RBAC APIs; fix Mail OOO hydration, append pagination & native HTML WebView; add downloadable `/smart-reports/*` Excel/PDF exports; replace Profile Change manual Media ID paste with file picker & remove fabricated employee/org-chart pay bars; wire Ticket close & reply uploads; build Sales Order detail/payment/catalog/GST; remove 14 silent `.catch()` swallows, add 401 refresh to `file-download.ts`, fix `confirm-action.tsx` retry & persist `accounting.tsx` switches. |
| **3.4 Phase 9 High-Adoption Differentiators (Bulk Approvals, Conversational AI & Transparent Shift Swaps)** | `UF-007`, `UF-008`, `UF-009` | Mobile + Backend | Add multi-select bulk Approve/Reject Manager Inbox + actionable push notification approvals (`UF-007`); wire RBAC-scoped mobile Conversational HR Assistant to existing AI/policy/ESS endpoints with explicit mutation confirmation (`UF-008`); surface upfront backend overtime/eligibility rules before shift-swap submission & overnight shift cards (`UF-009`). |

---

## Wave 4 — Automated Mobile QA Infrastructure & UI/UX Polish
**Target:** Prevent regressions across all 173 logical screens & 717 API calls and achieve 100% WCAG/UX compliance.
**Estimated Effort:** 5–7 engineering days

| Workstream | Gap IDs | Layers | Exact Scope |
|---|---|---|---|
| **4.1 Automated Render, Contract & E2E Test Suites** | `GAP-M044` | Mobile QA + CI | Add React Native Testing Library render tests for critical screens, schema-validated API payload contract tests (`hrms-api` / `paydesk-api` vs server Zod/Prisma), Playwright mobile-web (`390×844`) E2E suite, and Maestro iOS/Android device flows covering QA-01 through QA-09. |
| **4.2 UX, Accessibility, Vernacular Localization & Craft Sweep** | `GAP-M058`, `GAP-M059`, `GAP-M060`, `UF-010`, `UF-012` | Mobile | Fix all 16+ `<44px` tap targets, 3 `<16px` inputs/body, 4 dark-mode white backgrounds, add `otpauth` to iOS `LSApplicationQueriesSchemes`, fix `Appearance.setColorScheme(null)`, filter Search HR actions by role, reconcile Saved/More PEEK guide, remove unused `modal.tsx` & dead modal state; expose multi-language vernacular UI selector + VoiceOver/TalkBack label parity (`UF-010`); add local mid-form draft auto-save (leave/expense/timesheet), upgraded Digital Employee ID Card (`sheets/qr-badge.tsx`) & pre-upload file-size guardrails (`UF-012`). |

---

## Wave 5 — External Vendor & Store-Compliance Track (Requires Procurement / Account Approval)
**Target:** Unblock commercial third-party dependencies outside pure code changes.
**Dependencies:** Business approval, vendor contracts, Apple/Google developer console setup

| Workstream | Gap IDs | External Dependencies |
|---|---|---|
| **5.1 Commercial ISO 30107-3 L1/L2 PAD Liveness & Calibration** | `GAP-M010` | Procure FaceTec / AWS Rekognition Face Liveness / Azure Face Liveness / iProov, deploy `services/face-recognition/` inside private VPC, run 100–200 volunteer FAR/FRR calibration, complete DPDP legal DPIA sign-off (`FIX-035`). |
| **5.2 Native Apple IAP & Google Play Billing** | `GAP-M043` | Configure App Store Connect & Google Play Console subscriptions, integrate StoreKit 2 / Play Billing (`RevenueCat` or `expo-iap`) + backend receipt/webhook verification, fix `trial-reminder.ts` dynamic copy. |
| **5.3 Deferred Heavy-Admin Scope & Approved DB Migrations** | `GAP-M059`, `GAP-M060` | Execute the 7 prepared additive Prisma migrations (`FIX-025/028/031/039/053/058/062`) after Supabase PITR approval; keep heavy desktop-only authoring (DAG salary formulas, NSDL FVU `.jar`, SAML XML, DNS TXT, Super Admin CMS) cleanly Web-routed. |

---

## Phase 9 Market Intelligence Cross-Reference (Zero-Duplication Summary)
All findings from the 20-competitor user-feedback audit (`docs/masterhrms-mobile-deep-audit/user-feedback-intelligence/`) have been merged above with **strict deduplication**:
- **31 existing `GAP-M*` items** (`GAP-M001..M010`, `M012`, `M017..M018`, `M020..M035`, `M037`, `M042..M045`, `M047`, `M050`, `M054`, `M056..M060`) are market-validated as top recurring competitor 1-star triggers and retain their original IDs without duplication.
- **12 net-new user-feedback items (`UF-001`–`UF-012`)** are integrated directly into Waves 0–4 above (5 P1, 6 P2, 1 P3).
- **Full Traceability:** See [MASTERHRMS_USER_FEEDBACK_OPPORTUNITY_MATRIX.csv](user-feedback-intelligence/MASTERHRMS_USER_FEEDBACK_OPPORTUNITY_MATRIX.csv) and [USER_FEEDBACK_BASED_IMPLEMENTATION_ROADMAP.md](user-feedback-intelligence/USER_FEEDBACK_BASED_IMPLEMENTATION_ROADMAP.md).
