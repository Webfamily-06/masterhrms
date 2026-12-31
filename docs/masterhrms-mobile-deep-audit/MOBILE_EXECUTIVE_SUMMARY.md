# MasterHRMS — Mobile Application Deep Functional Audit: Executive Summary

- **Audit Date:** December 30, 2026
- **Verified Codebase Baseline:** Commit `c91248da` (`HEAD` of `main`)
- **Audit Mode:** Strictly Read-Only Forensic Discovery & Planning (**ZERO source code, schema, config, or production DB mutations made**)
- **Repository Scope Audited:**
  - **Mobile App (`mobile-app/`):** `122` route/layout files -> **`173` logical mobile screens** (`107` standalone screens + `28` ESS modules + `28` HR modules + `10` Talento sections), `717` API calls across `4` service modules (`hrms-api.ts`, `paydesk-api.ts`, `phase3.service.ts`, `chat-api.ts`), `10` Zustand stores, `22` utilities/locales, `1` Expo native config plugin + `6` iOS Swift/ObjC files, and `27` unit/guard test files (`118/118` passing, `0` TypeScript errors).
  - **Web App (`CMS/`):** `583` workspace pages across `28` core + `9` extended HRMS modules, sidebar registries, MapLibre maps, DPDP privacy modals, and `socket.ts`.
  - **Backend & DB (`server/` + `services/`):** `188` route files (`6,988` mounted Express routes), `464` Prisma models (`schema.prisma`), and `services/face-recognition/` Python microservice.
  - **Competitor Mobile Benchmark:** All **20 required HRMS mobile applications** verified via official Google Play Store listings and official vendor documentation (no fabricated claims).

---

## 1. Headline Verdict

MasterHRMS Mobile already possesses an **unusually broad Super-App footprint** (`173` logical screens spanning ESS, HR operations, 22 HR Payroll screens, 12 Chat/WebRTC screens, 5-view Calendar, 5-tab Projects, Hybrid Mail, AI Copilot, and 6 Indian languages) and compiles cleanly (`0` TS errors, `118/118` unit/guard tests passing).

**However, the mobile application is NOT yet production-ready.** Deep source-to-database tracing revealed that high UI breadth masks **critical broken workflows (`F5`), silent attendance data loss, 5 horizontal IDORs, 7 independent root causes trapping users on Live Alerts, a spoofable SHA-256 Selfie AI stub blocked by a 403 DPDP consent wall, zero native maps or background GPS tracking, 5 guaranteed HTTP 400/404 API crashes, and App Store rejection risk (`voip` declared without CallKit)**.

---

## 2. Verified Counts — Feature Depth, Gap Register & API Contracts

All counts below are machine-verified directly against the CSV single-source-of-truth matrices generated in this audit.

### A. Feature Depth Classification (`MOBILE_FEATURE_DEPTH_MATRIX.csv` — `87` Audited Feature Capabilities across `37` Modules + Infrastructure)

| Code | Classification | Verified Count | Share | Representative Verified Examples |
|---|---|---:|---:|---|
| **F1** | **Fully Functional** | **14** | 16.1% | 2FA/OTP & Backup Codes, Password Reset, Biometric Lock, Digital QR ID & Profile, ESS Payslip/Tax/Form 16, Calendar (5 views/ICS/Public Booking), Core Chat Messaging & Attachments, Workspace Tasks, ESS Drive/Files, Shift Rules, Core HR Payroll Review/Bridge/Routing/Insights/Simulator, AI Copilot & Agent Governance |
| **F2** | **Partially Functional** | **19** | 21.8% | Home Dashboard, Online GPS Punch, Leave Management, Regularisation, Directory/Org Chart, Profile Change Requests, HR Employee 360, Pay Hub (Bank Splits/Skia), Expense Claims, Business Trips, Unified Approvals, Projects 5-Tab Workspace, Notifications Center, Helpdesk, Hybrid Mail, App Settings, CRM Leads & Sales |
| **F3** | **UI Only** | **4** | 4.6% | Selfie AI Face Matching runtime (`sandbox_face_v1` SHA-256 stub; Python YuNet+SFace unwired), HR Recruitment Pipeline (`stepCandidateStage` fake `setTimeout` local state), Chat Disappearing Messages (backend no-op) + Fake Voice Transcribe, HR Workspace Roles (`roles.tsx` hardcoded 5-role constant) |
| **F4** | **API Connected but Incomplete** | **9** | 10.3% | HR Field Ops Monitoring (3 text lists), ESS Recruitment (read-only tasks/assessments), Company Setup Onboarding Checklist (`Setting` flags only), Chat Location Picker (static live stub), Performance & Succession (read-only HR, no ESS self-appraisal/OKR updates), Training/LMS (no SCORM/video player; blind `1.0` pass), HR Reports (no exports, hardcoded `94%`), ESS Benefits (100% read-only), EWA (drops eligibility reason & fee) |
| **F5** | **Broken Functionality** | **22** | 25.3% | **Live Alerts close/dismiss (7 root causes)**, **Offline Punch V2 Sync (silent data loss)**, **Core Attendance IP/QR policy enforcement**, **Talento Attendance Status (fabricated directory badges)**, **ESS Daily Report (Todo silo)**, **Selfie AI Gallery bypass / Attendance tab phantom selfie / 403 DPDP deadlock**, **Field Ops 5 horizontal IDORs**, **Native OAuth redirect trap + Super Admin bypass**, **Shift Swap `swapDate` 400**, **HR Payroll Suite (6 ignored params + duplicate PayCalendar + broken `getFinalPayList` + ₹0 off-cycle)**, **Manager Hub -> `/hr/timesheets` lockout**, **Project Email Update 404**, **Chat Pagination wipeout + Empty Group `seenBy` + Web->iOS `.webm`/`.m4a` voice crash**, **ESS Asset Request 400**, **ESS Document Request 400**, **Bug Report SDK 58 crash**, **ESS Suggestion Box 400 + Empty Kudos**, **ESS Resignation LWD drop**, **HR Plant Visitor 400**, **Document Attachment SDK 58 base64 crash** |
| **F6** | **Missing Mobile Feature** *(Web Exists)* | **11** | 12.6% | Interactive MapLibre Field/Chat Maps, HR Smart Attendance Review Queue & Kiosk, Editable Attendance Matrix / Biometric Devices / Month Lock, HR Shift Master & Roster Planner, 14+ HR Payroll Admin/Statutory Filing Screens, Receipt OCR Auto-Fill, Workflow Studio & Delegation, Standalone Task Gantt/Kanban, Live Store Retail Alerts & Reopen, Tenant Executive / 4 Smart Dashboards, Additional 3 OAuth Providers |
| **F7** | **Mobile-Specific Capability Missing** | **7** | 8.0% | ISO 30107-3 PAD Liveness & On-Device Face Quality, Native Map SDK + Background GPS Tracking (`expo-task-manager` / background perms) + OS Geofencing, Mock-GPS (`LocationObject.mocked`) & Accuracy Enforcement, iOS CallKit/PushKit VoIP (App Store risk), Android Kotlin Native Modules (`MasterHrmsCallNative`, `MasterHrmsLiveActivity`, `ChatBubbleActivity`, `NotificationActionReceiver`), Apple IAP / Google Play Billing, Web->Mobile Realtime Sync (`punch:new`, `notification:new`, `popup:new`, `announcement:published`, `field:sos:triggered`) & Automated UI/E2E Device Tests |
| **F8** | **Not Applicable** | **1** | 1.1% | Super Admin Platform Console (intentionally blocked), Hardware POS cash-drawer/thermal terminals, SAML XML / DNS TXT / Protean FVU `.jar`, `app/modal.tsx` boilerplate & `app/apps/chat.tsx` redirect |
| **UNK** | **Unknown / Demo Required** *(Competitor Parity Cells)* | ***(Tracked in Competitor Benchmark)*** | — | Competitor-only cells lacking public documentation (e.g., offline punch & continuous breadcrumb routing for several enterprise vendors — explicitly tagged `UNKNOWN / DEMO REQUIRED` in `MOBILE_COMPETITOR_BENCHMARK.md`; **0 unknown features inside MasterHRMS codebase**, since 100% of MasterHRMS source was verified directly) |
| | **TOTAL AUDITED CAPABILITIES** | **87** | **100%** | |

### B. Consolidated Gap Register (`MOBILE_GAP_REGISTER.csv` — `60` Verified Gaps)

| Priority | Count | Description |
|---|---:|---|
| **P0 — Critical Security, Data Integrity or Production Blocker** | **21** | Live Alerts traps/perpetual banners/cache bust (4), Offline punch silent data loss (1), Field Ops 5 horizontal IDORs (1), AttendanceService broken IP/QR + Mumbai coords (1), Selfie AI SHA-256 prod bypass + 403 DPDP deadlock + no PAD (3), ESS Asset/Doc/Feedback & HR Plant 100% HTTP 400s (4), HR Recruitment fake stub (1), Project Email Update 404 (1), SDK 58 Bug Report & Attachment crashes (2), Talento fabricated status (1), Native OAuth trap + Super Admin bypass (1), iOS `voip`/Android missing native modules (1) |
| **P1 — Major Business Workflow or Core Functionality Failure** | **23** | Legacy broadcast persistence, DynamicIsland close, SOS push/ack, Native Map SDK + BG GPS + Mock-GPS, Chat pagination/Seen-By/voice/location, Asymmetric realtime sync, Shift Swap 400 & UI, Manager Timesheets lockout, Paydesk 6 query params + duplicate calendar + Final Pay, Bank Split mask overwrite + Skia Web, Daily Report Todo silo, Empty Kudos & HR Engagement keys, Resignation LWD drop, Company Setup flag-only, Fake SCORM pass, Read-only Performance, Static HR Roles & Logout punch loss, Push cold-start race, Missing IAP/Play Billing, Zero UI/E2E tests |
| **P2 — Important Missing Capability or Incomplete Integration** | **13** | Read-only HR Documents / ESS Benefits, Receipt OCR / Claim edit / EMI, Per-trip expenses, Hybrid Mail OOO/pagination/WebView, Chat Disappearing/Unarchive/Video thumbs, Downloadable Smart Reports, HR Assets & QR scanner, Profile Change file picker & fabricated pay bars, Ticket close/reply upload, Sales Order detail/catalog, EWA eligibility details, 14 silent `.catch()` swallows |
| **P3 — UI/UX Polish or Heavy Desktop-Admin Scope** | **3** | Dark-mode contrast / `<44px` tap targets / `<16px` text / `otpauth` scheme / dead files, 14+ Web-only Payroll Admin screens, Tenant Governance admin screens |
| **TOTAL TRACKED GAPS** | **60** | Broken down by type: `28` Existing Feature Bugs, `15` Web/Mobile Parity Requirements, `8` Backend Dev Requirements, `5` Architecture/Infra Requirements, `2` Third-Party Integrations, `1` Mobile Frontend Requirement, `1` UI/UX Improvement |

### C. API Contract Audit (`MOBILE_API_AND_BACKEND_DEPENDENCY_MATRIX.csv` — `717` Calls Inspected -> `36` Defect Groups + `1` Healthy Summary)
- **P0 API Contract Failures (`12`):** `4` guaranteed HTTP 400 crashes, `1` missing 404 endpoint (`/api/projects/:id/email-update`), `1` silent data-loss endpoint (`sync-offline-punches`), `1` 403 mobile deadlock (`enroll-face`), `1` SHA-256 prod guard bypass (`smart-attendance/punch`), `1` broken Prisma model/column policy check (`ipGroup`/`QrCodeGroup`), `1` 5-endpoint horizontal IDOR (`field-ops`), `1` perpetual banner/updatedAt dismissal bug, `1` Expo SDK 58 raw `fetch` upload crash.
- **P1 API Contract Defects (`18`):** Shift swap `swapDate` 400, unwired telemetry + dropped fields, SOS missing push/ack, resignation `lastWorkingDate` drop, legacy daily-report silo, Engagement `kudosFeed` & `_count.responses` mismatches, 6 `paydesk-api.ts` query/unwrap/duplicate/off-cycle/checklist issues, Chat location/voice/seenBy/pagination mismatches, direct APNs failure, blind SCORM `1.0` sync.
- **P2 API Contract Defects (`6`):** Dead `/tickets/:id/reply` fallback, 3 ignored Paydesk filters, ignored HR reimbursement remarks, fake voice transcribe stub, no-op disappearing messages, `14` silent-catch read methods.
- **Verified Healthy Shared Contracts:** `~675` remaining endpoints across Calendar, Auth, Leave, Core Payroll, Core Chat, Tasks, Core Projects, Files, Notes, Meetings, Alumni, and AI Copilot are cleanly mounted with matching HTTP verbs.

---

## 3. Deep-Dive Highlights (The 4 Priority Audit Targets)

1. **Live Alerts (Why Users Cannot Close/Dismiss):** Verified **7 distinct root causes** — not one: (1) iOS Notification Detail `<Modal>` embeds `<BottomSheetFrame>` whose `<Stack.Toolbar>` X button cannot render inside `<Modal>`; (2) Android/Web `BroadcastPopupSheet` omits `disableBackdropDismiss` leaving an invisible full-screen overlay + iOS swipe leaks `activePopup` + cold-start `canGoBack()` dead-end; (3) Backend `global-notification.service.ts:959,975` keeps `dismissible=false` after acknowledgement so mandatory banners never hide; (4) `refreshCampaignAggregates` mutates global `@updatedAt`, busting Mobile's `id:updatedAt` key every 2 minutes; (5) Legacy `Setting` JSON broadcasts have zero server-side per-user dismissal; (6) `DynamicIslandHost` floating pill has zero close/swipe gesture; (7) Live Store Alerts misread `linkTo` vs `href` & Emergency SOS omits Pusher/Push/Acknowledge/polling.
2. **Selfie AI:** **Zero real AI/ML executes in runtime today.** Real OpenCV YuNet + SFace exists in `services/face-recognition/` but is **dead code** never imported by `smart-attendance.routes.ts`. Runtime uses SHA-256 `sandbox_face_v1`, allows exact photo replay (`98.4%`) in production, breaks fail-closed if `FACE_MATCH_PROVIDER` changes, allows 1-tap Gallery spoofing on Mobile, punches without any photo on the Attendance tab `Selfie AI` chip, and blocks every fresh Mobile user with `403 BIOMETRIC_CONSENT_REQUIRED` due to missing DPDP UI.
3. **Field Maps & Employee Tracking:** Web upgraded to interactive **MapLibre GL** maps (`FieldLiveMap`, `FieldRouteMap`, `BranchGeofenceMapPicker`), whereas **Mobile has ZERO map SDK, ZERO background GPS daemon (`expo-task-manager`/permissions absent), ZERO telemetry pinging (`syncOfflineTelemetryBatch` unused), ZERO mock-GPS check, random timestamp `deviceUid`, 0 km visit distance, 5 P0 horizontal IDORs, and silent offline attendance data loss (`sync-offline-punches` writes only to `Setting` JSON)**.
4. **Chat & Communication:** Strongest native suite (12 screens, WebRTC, 30 MB attachments, dual Socket/Pusher), but marred by zero native map preview, static Live Location stub + hidden `livePill`, cross-platform Voice Note `0:00` + Web->iOS `.webm`/`.m4a` playback crash + fake `"Transcribe"`, permanently empty Group `"Seen By"`, 12s refetch wiping paginated older history, in-thread search not scrolling, no-op Disappearing Messages, one-way Archive/Restrict, and **App Store rejection risk** from declaring iOS `voip` without CallKit/PushKit plus missing Android Kotlin native call/bubble modules.

---

## 4. Complete Deliverables Index (`docs/masterhrms-mobile-deep-audit/`)

1. [MOBILE_APP_COMPLETE_INVENTORY.md](MOBILE_APP_COMPLETE_INVENTORY.md) — All `122` files / `173` logical screens + services, stores, utils, plugins & tests
2. [MOBILE_VS_WEB_FEATURE_COMPARISON.md](MOBILE_VS_WEB_FEATURE_COMPARISON.md) — 37-module Web vs. Mobile matrix, bidirectional realtime audit & prior audit reconciliation
3. [MOBILE_MODULE_FUNCTIONAL_AUDIT.md](MOBILE_MODULE_FUNCTIONAL_AUDIT.md) — End-to-end workflow verification across all 28 core + 9 extended modules
4. [CHAT_AND_COMMUNICATION_AUDIT.md](CHAT_AND_COMMUNICATION_AUDIT.md) — Forensic Chat, Maps/Location, Media/Voice, Receipts, Pagination & VoIP audit
5. [LIVE_ALERTS_WORKFLOW_AUDIT.md](LIVE_ALERTS_WORKFLOW_AUDIT.md) — Complete 12-step lifecycle & 7-root-cause unclosable Live Alerts diagnosis
6. [SELFIE_AI_IMPLEMENTATION_AUDIT.md](SELFIE_AI_IMPLEMENTATION_AUDIT.md) — 11-criterion forensic Selfie AI, DPDP consent, PAD & unwired YuNet/SFace audit
7. [FIELD_MAPS_AND_TRACKING_AUDIT.md](FIELD_MAPS_AND_TRACKING_AUDIT.md) — 13-criterion Field Maps, Background GPS, Offline Sync, Geofencing & IDOR audit
8. [MOBILE_COMPETITOR_BENCHMARK.md](MOBILE_COMPETITOR_BENCHMARK.md) — Evidence-backed mobile benchmark across all 20 HRMS competitors with verified URLs
9. [MOBILE_FEATURE_DEPTH_MATRIX.csv](MOBILE_FEATURE_DEPTH_MATRIX.csv) — `87` capabilities classified strictly under `F1`–`F8`
10. [MOBILE_GAP_REGISTER.csv](MOBILE_GAP_REGISTER.csv) — `60` prioritized gaps (`21` P0, `23` P1, `13` P2, `3` P3) with dependencies & fixes
11. [MOBILE_API_AND_BACKEND_DEPENDENCY_MATRIX.csv](MOBILE_API_AND_BACKEND_DEPENDENCY_MATRIX.csv) — `36` defective/incomplete API contract groups + `~675` healthy contracts
12. [MOBILE_END_TO_END_QA_SCENARIOS.md](MOBILE_END_TO_END_QA_SCENARIOS.md) — `9` end-to-end multi-role/device QA suites & regression tests
13. [MOBILE_UI_UX_AND_DEVICE_COMPATIBILITY_AUDIT.md](MOBILE_UI_UX_AND_DEVICE_COMPATIBILITY_AUDIT.md) — iOS/Android/Web compatibility, A11y tap targets, Dark Mode & fabricated metrics audit
14. [MOBILE_IMPLEMENTATION_PRIORITY_ROADMAP.md](MOBILE_IMPLEMENTATION_PRIORITY_ROADMAP.md) — 6-Wave execution plan (`Wave 0`–`Wave 5`)
15. [MOBILE_EXECUTIVE_SUMMARY.md](MOBILE_EXECUTIVE_SUMMARY.md) — This consolidated executive report

---

**STOP GATE:** Per audit governance, **no source code, Prisma schema, configuration, or database records have been modified.** Please review the findings and [MOBILE_IMPLEMENTATION_PRIORITY_ROADMAP.md](MOBILE_IMPLEMENTATION_PRIORITY_ROADMAP.md) and confirm which wave(s) (starting with **Wave 0 P0 Hotfixes**) you authorize for implementation.
