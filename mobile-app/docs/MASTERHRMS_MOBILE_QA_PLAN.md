# MasterHRMS — Mobile QA & Validation Plan

> **Phase 10 Deliverable (Verified at HEAD `e6e90435`):** Role-based end-to-end validation matrix across 8 target personas (+ Super Admin negative security test), 12 functional/security domains, and Android + iOS platform acceptance criteria.

---

## 1. Role-Based Test Personas & Environment Matrix

| # | Persona | Account / Setup | Expected Workspace Mode & Capabilities |
|---|---|---|---|
| **P1** | **Normal Employee** | `employee@masterhrms.com` (Role: `employee`, no direct reports) | Employee 5-tab navigation only (`Home`, `Attendance`, `Requests`, `Explore`, `Profile`). ZERO HR Hub / HR tabs / `/hr/*` access. Deep-linking `/hr/employees` or `/hr/payroll` renders `"HR Access Required"` and API returns `403 HR_ROLE_REQUIRED`. |
| **P2** | **Full HR Admin / Manager** | `hr@masterhrms.com` (Role: `hr_admin` + employee record) | Defaults to HR 5-tab navigation (`Dashboard`, `Approvals`, `People`, `Modules`, `Profile`) + 1-tap Workspace Switcher (`HR Workspace` ⇄ `My ESS`). Can approve leaves/regularizations/claims, broadcast announcements, schedule org calendar events, and open direct chat from HR Employee Directory. |
| **P3** | **Manager with Direct Reports (Non-HR)** | Employee account assigned as `managerId` on ≥ 1 direct report | Employee 5-tab navigation; `Requests` tab exposes **Team Approvals** segment (`canApprove: true` from `/api/v1/mobile/approvals/unified`); can approve/reject ONLY direct reports' requests, NOT unrelated departments or HR payroll. |
| **P4** | **Restricted HR User (Granular Perms)** | Custom WorkspaceRole with `hr.employees.view` & `hrm.recruitment.*` ONLY (no `payroll.*`, no `hrm.organization.*`) | HR Workspace shows **People** and **Recruitment ATS** only. **Payroll, Compliance, and Company Profile** modules are hidden in UI and return `403` if deep-linked. |
| **P5** | **Employee + Assigned Core Modules** | Employee granted `crm.leads.view`, `project.tasks.view`, or `support.tickets.view` | Employee navigation + `Explore` hub surfaces ONLY the explicitly permitted Core Module apps (`Projects`, `CRM Leads`, `Support Tickets`); unpermitted core modules stay hidden. |
| **P6** | **Tenant with NO Optional Add-ons** | Tenant with only base `hrms` core module active (`activeAddons: []`) | Add-on gated screens (`EWA`, `Benefits`, `POSH`, `Kudos/Engagement`, `Preboarding`, `Appraisal Cycles`, `People Analytics AI`, `Biometric Sync`) are completely hidden from menus & tabs; zero broken 403 buttons. |
| **P7** | **Tenant with Optional Add-ons Enabled** | Tenant with `earned-wage-access`, `benefits-admin`, `posh-compliance`, `engagement-suite`, `appraisal-cycles` active | All entitled add-ons appear dynamically in `Explore` / `HR Modules` immediately after `/auth/me` + `/mobile/bootstrap` sync and load live data with `200 OK`. |
| **P8** | **Dual-Mode User (HR + Employee)** | User with HR role + active Employee profile | Can toggle `HR Workspace` ⇄ `My ESS` seamlessly from Header/Profile; switching modes swaps bottom tabs immediately without re-login and preserves tenant isolation. |
| **P9 (Negative)** | **Platform Super Admin** | `super_admin` account | **STRICTLY BLOCKED:** Login returns `403 SUPER_ADMIN_MOBILE_ACCESS_DENIED`; cached/deep-linked Super Admin session is auto-purged on launch with `"Use Web Super Admin Portal"` message. |

---

## 2. Core Functional & Security Validation Matrix (12 Domains)

| Domain | Verification Scenarios & Acceptance Criteria |
|---|---|
| **1. Login & Tenant Resolution** | Resolve valid tenant slug via `/sheets/workspace-config` → branding updates; invalid slug shows inline error; valid login stores tokens in `expo-secure-store` (not plaintext); MFA/2FA OTP flow works; Forgot Password 3-step flow succeeds; Super Admin login hard-blocked (`403`). |
| **2. Navigation Visibility** | P1 sees 5 Employee tabs (no HR); P2 sees 5 HR tabs + Mode Switcher; P4 sees only permitted HR modules; P6 hides all disabled add-ons; deep-linking unauthorized routes shows gated empty state. |
| **3. API Authorization** | Replay P1's Bearer token against `GET /api/v1/hr/employees`, `GET /api/v1/hr/payroll/runs`, `POST /api/v1/hr/leave/applications/:id/approve` → every call MUST return HTTP `403`. |
| **4. Dashboard Data** | P1 Home loads `/api/v1/me/dashboard` first (skeleton → data < 1.5s), defers widget deck, makes ZERO full-directory requests; P2 HR Dashboard loads `/api/v1/hr/dashboard` + HR widgets with live counts matching Web CMS. |
| **5. Attendance Actions** | Clock In (Office GPS / Selfie / Field / WFH), Start Break, End Break, Clock Out all persist and match Web CMS. Airplane Mode punch queues to `offlineQueue` (badge shown) and auto-syncs idempotently via `/api/v1/mobile/sync-offline-punches` on reconnect (duplicate replay produces zero duplicate records). |
| **6. Leave Application** | Apply leave via native `formSheet` (`/sheets/apply-leave`, validates dates, half-day, balance); appears immediately in `My Leaves` and in P2/P3 approval queue; tapping row opens `/sheets/application-status` with animated `ApprovalStatusHero`; Cancel pending leave restores balance and updates UI in place. |
| **7. Approval Workflows** | P2/P3 opens `/sheets/approval-confirm` (`ApprovalStatusHero`) to approve/reject leave, regularization, profile change, claim, and EWA; double-tap or concurrent approval returns `409 ALREADY_DECIDED` cleanly without crash; employee sees updated status immediately on pull-to-refresh. |
| **8. Payroll Access** | P1 views ONLY own payslips, CTC structure, tax declarations, Form 16; PDF opens/shares cleanly; privacy blur hides amounts on demand; P1 cannot read another employee's payslip ID (`403`/`404`). |
| **9. Document Access** | Employee views assigned vault docs, acknowledges company policy (persists timestamp), requests NOC/Employment Letter; HR approves letter request and employee sees issued document. |
| **10. Notifications, Chat & Calling** | Push token registers via `POST /api/v1/mobile/push/register`; incoming chat messages, swipable media gallery (zoom/download/react/delete), staged `media-preview` uploads, voice notes, external Maps handoff, and 2-way WebRTC audio/video + Android 14/15 `MediaProjectionService` screen share + unified Web/Mobile in-call Room Chat (with responsive keyboard) + instant call-ended sync (`GET /api/calls/:id/signals`) work end-to-end; tapping HR Employee row Chat icon opens direct chat thread; Calendar Year/Month/Day scroller & HR event scheduling persist across reload. |
| **11. Logout & Session Expiry** | Logout calls `POST /api/v1/auth/logout`, unregisters push device, clears SecureStore, **and executes `queryClient.clear()`**. Expired token (`401`) triggers single-flight refresh; revoked session redirects cleanly to Session Expired → Login with zero stale data flash. |
| **12. Tenant Data Isolation** | Sign out of Tenant A → Sign in as Tenant B on the same device: verify zero Tenant A dashboard KPIs, employees, chats, calendar events, or payslips appear even for 1 frame (`tenantId`-scoped query keys + cache purge). |

---

## 3. Platform-Specific Validation Checklists

### 3.1 Android Validation (Physical Device + Emulator, Android 12–15 / API 31–35)
- [ ] Signed release APK (`< 50 MB` `arm64-v8a` with `expo.useLegacyPackaging=true`, `v2` + `v3` scheme verified by `apksigner`) installs cleanly as both fresh install and upgrade over previous `versionCode`.
- [ ] Bottom sheets & floating popups render full body height (no 0px Yoga collapse), and Liquid Glass cards render with `elevation: 0` outset `boxShadow` (zero dark inner-box shadow bleed).
- [ ] Android 14/15 `MediaProjectionService` (`enableMediaProjectionService = true` in `MainApplication.kt`) streams live phone screen share cleanly to Webapp & peer mobile devices.
- [ ] System back gesture & hardware back button unwind nested stack screens and `formSheet`s cleanly without exiting the app prematurely.
- [ ] `softwareKeyboardLayoutMode: "resize"` + `<KeyboardAwareScrollView>` keeps focused inputs and Submit CTAs visible above soft keyboard on small (`360×800`) and standard (`390×844`) screens.
- [ ] Foreground Service & Full-Screen Intent incoming call notification wakes device when app is backgrounded/locked (Android 13+ `POST_NOTIFICATIONS` granted).
- [ ] Camera (selfie punch / receipt photo / video call), Fine Location (geofence punch), Microphone (voice notes / WebRTC), and Biometric Prompt (`USE_BIOMETRIC`) request permissions gracefully and recover cleanly if denied.
- [ ] Cold start to interactive dashboard < 2.5s; zero ANRs, zero memory leaks on 20+ screen transitions, zero `0/59` raw crashes.

### 3.2 iOS Validation (iOS 26+ Liquid Glass Device + Simulator)
- [ ] Native `<Stack>` headers (`headerLargeTitleEnabled`, `headerTransparent: true`), swipe-from-left-edge back gesture, and `<Stack.Toolbar>` leading/trailing icons align cleanly around Dynamic Island / Safe Area insets.
- [ ] Every modal uses `presentation: 'formSheet'` with `sheetAllowedDetents`, `sheetGrabberVisible: true`, and transparent iOS Liquid Glass backdrop (no dark-scrim `<Modal>`).
- [ ] Full Light Mode & Dark Mode verification using `Color.ios` + `DynamicColorIOS` (zero hardcoded white/black boxes, legible contrast ≥ 4.5:1).
- [ ] Face ID / Touch ID unlock (`NSFaceIDUsageDescription`), Push Notifications (`APNs`), VoIP/Background Audio (`UIBackgroundModes`), Camera, Photo Library, and Location work without Info.plist crashes.
- [ ] Accessibility: Dynamic Type scaling, VoiceOver labels on all icon buttons (`Call`, `Email`, `Chat`, `Approve`, `Reject`, `Schedule Event`), and `Reduce Motion` system setting disables spring/stagger/shimmer motion cleanly.

---

## 4. Phase D Execution Ledger (Empirical Results — Release Gate Open Pending Hardware Sign-Off)

> **Release Gate Status:** **NOT YET PRODUCTION-SIGNED-OFF** — All software/RBAC/build/Playwright-web checks passed (`0` failures), while physical Android USB hardware testing (`adb devices` = 0 attached), live credentialed P2–P9 backend replay (test accounts require non-locked QA credentials via env vars), and macOS/iOS 26+ hardware testing remain **BLOCKED** pending device availability.

### Verified Passed
- **RBAC & Entitlement Unit Matrix (`P1`–`P9`, 55/55 + 6/6 assertions PASS):** Verified `utils/roles.ts`, `utils/permissions.ts`, `services/query-client.ts` (`registerQueryScopeResolver` Tenant A vs Tenant B distinct hashed keys + `clearAllQueryCaches()` on `signOut()`), HR Intern title-heuristic negative test, granular `hr/approvals` RBAC, `P3` manager scoping, `P4` restricted HR, `P5` employee+core modules, `P6` no-addons vs `P7` full-addons, `P8` dual-mode switch, and `P9` Super Admin total client lockout.
- **Playwright Live Expo Web (`http://localhost:8081`, 390×844 viewport, `0` console errors):**
  - **P1 (`employee@masterhrms.com`, Alex Rivera):** Biometric quick-unlock → Employee 5-tab bar (`Home`, `Attendance`, `Requests`, `Explore`, `Profile`), ZERO HR switcher/tabs; live dashboard KPIs, upcoming holiday, and privacy-masked `/ess/payroll` (`₹ ••,•••.••`) verified.
  - **P1 Deep-Link Security Gates:** `/hr/approvals` → `Access Restricted`; `/sheets/hr-announcement` → `HR Access Required`; `/talento/payroll-detail` → `HR & Admin Access Only` (verified via network trace: **0** unauthorized payslip/payroll HTTP requests); `/apps/leads` & `/apps/sales` → `Module Not Enabled`.
  - **Dark Mode + Reduce Motion:** Verified `/apps/calendar` & `/ess/payroll` under `prefers-color-scheme: dark` + `prefers-reduced-motion: reduce` with `0` console errors.
- **Android Release Artifact (`MasterHRMS-v2.0.6-production.apk`):** Built cleanly targeting `https://www.masterhrms.com` (`35.49 MB` < `50 MB`, `versionCode='7'`, `versionName='2.0.6'`, `arm64-v8a`, `apksigner verify` V2+V3 PASS, `libjingle_peerconnection_so.so` & `index.android.bundle` verified present).
- **Static Hygiene & Typecheck:** `tsc --noEmit` = `0` errors; `0` `Alert.alert`, `0` `<Modal>`, `0` `lucide-react-native`/`@expo/vector-icons` across all `142` app & component files; `27/27` Phase B files verified (`0` missing skeletons/ErrorStates, `0` leftover `<LoadingState>`).

### Blocked (Awaiting Physical Hardware / Non-Locked QA Credentials)
- **Live Backend HTTP Replay for P2–P9 (`http://localhost:4000`):** Local `hr@masterhrms.com`, `employee@masterhrms.com`, and `superadmin@masterhrms.com` accounts returned `423 ACCOUNT_LOCKED` during credential probing (do not modify DB directly); re-run live HTTP + Playwright multi-persona sign-in once QA passwords are supplied via environment variables and lockout cooldown clears.
- **Physical Android 12–15 Hardware Sign-Off:** `adb devices` reported `0` attached devices — physical installation of `MasterHRMS-v2.0.6-production.apk`, cold-start timing (`< 2.5s`), hardware BiometricPrompt, FCM lockscreen full-screen incoming call wake, and 2-device WebRTC + Android 14/15 `MediaProjectionService` screen share require a connected physical Android phone.
- **Physical iOS 26+ Device / Simulator Sign-Off:** Workstation is Windows — native iOS 26+ `UIGlassEffect` rendering, Dynamic Island safe-area alignment, Face ID (`NSFaceIDUsageDescription`), APNs VoIP/Push, and VoiceOver/Dynamic Type require macOS/Xcode + an iOS 26+ device.
