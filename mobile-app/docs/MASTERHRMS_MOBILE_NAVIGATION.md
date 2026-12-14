# MasterHRMS — Final Mobile Application Navigation Architecture

> **Phase 5 Deliverable (Verified at HEAD `e6e90435`):** Unified React Native (Expo Router) navigation architecture for Android & iOS covering Role-Based Experience (HR vs Employee), Authorized Multi-Workspace Mode Switching, Strict Super Admin Blocking, **62 Implemented Screens + 9 Layouts/Special Files**, and Preserved Onboarding/Auth Flows.

---

## 1. Core Architectural & Access Principles

1. **One Unified Android & iOS Binary (`com.masterhrms.app`):** Dynamically adapts navigation tabs, hubs, and actions from server-authoritative `GET /api/v1/auth/me` (`roles`, `workspaceRole`, `permissions[]`, `coreModules[]`, `activeAddons[]`) + `GET /api/v1/mobile/bootstrap` (`modules[]`, `enabledModuleKeys[]`, `branding`).
2. **Strict Super Admin Prohibition (Defense-in-Depth — VERIFIED LIVE):**
   - **Backend Layer:** `server/src/routes/auth.routes.ts:887-904` rejects `super_admin` login on mobile clients (`x-client-platform: mobile`, `x-mobile-app: true`) with HTTP `403 SUPER_ADMIN_MOBILE_ACCESS_DENIED`.
   - **Client Layer (Implemented):** `isSuperAdminUser(user)` in `mobile-app/utils/roles.ts`, `types/chat.ts`, `store/app-store.ts`, `services/api.ts`, `app/_layout.tsx`, `app/loading.tsx`, and `app/system-status.tsx` blocks Super Admin during login, hydration, and API intercept, automatically signing out and showing the `"Super Admin Web-Only"` status screen.
   - **Remaining Micro-Hardening:** Remove the job-title heuristic fallback (`desig.includes('hrmanager' | 'hradmin' | 'humanresources')`) at `utils/roles.ts:86-87` so only server-verified roles/permissions unlock HR UI chrome.
3. **Preserve Completed Flows (Do Not Rebuild):**
   - Opening Orbital Splash (`app/index.tsx`)
   - 3-Slide Lottie Onboarding (`app/onboarding.tsx`: Live Shift & Workforce Insights → Digital Employee ID & Team Profiles → Your Enterprise Workspace Connected)
   - Device Permissions Setup (`app/permissions.tsx`)
   - Login + Tenant Resolution + Forgot/Reset Password + 2FA OTP + Biometric Unlock (`app/auth/*`, `app/sheets/workspace-config.tsx`)
4. **Authorized Multi-Workspace Mode Switching (`activeWorkspaceMode: 'employee' | 'hr'`):**
   - **Employee-only user:** Locked to `'employee'` mode (HR Hub, HR tabs, and `/hr/*` routes hidden & guarded).
   - **HR / Manager / Tenant Admin user (who also has an Employee record):** Defaults to `'hr'` mode (or last remembered mode) with a **1-tap Workspace Mode Switcher pill** in the Top Header & Profile Screen (`HR Workspace` ⇄ `My ESS`) so HR users can also punch in, view their own payslips, and apply for their own leave seamlessly!
   - **Manager with Direct Reports (non-HR):** Uses Employee bottom navigation with an elevated **Team Approvals** queue inside the `Requests` tab (driven by `canApprove` from `/api/v1/mobile/approvals/unified`).

---

## 2. Complete App-Level Navigation State Machine

```
App Launch (RootLayout _layout.tsx)
 │
 ├─[1] Splash & Hydration (app/index.tsx)
 │     ├─ Hydrate SecureStore + AsyncStorage + Runtime Production API Origin
 │     ├─ If Super Admin role detected in cached session → Force Sign-Out → /auth/login (Blocked Banner)
 │     ├─ If token && biometricEnabled && isLocked → /auth/biometric-unlock
 │     ├─ If token && !isLocked → /loading (Bootstrap: /api/v1/auth/me + /api/v1/mobile/bootstrap)
 │     ├─ If !token && !onboardingDone && !hasLoggedInBefore → /onboarding (3 Existing Slides)
 │     ├─ If !token && onboardingDone && !permissionsDone → /permissions
 │     └─ Else → /auth/login
 │
 ├─[2] Pre-Auth Stack
 │     ├─ /onboarding (3 preserved Lottie slides)
 │     ├─ /permissions (Location, Camera, Notifications, Biometrics)
 │     ├─ /auth/login (Email/Password + Workspace Config Sheet /sheets/workspace-config)
 │     ├─ /auth/otp (Email OTP / TOTP 2FA verification)
 │     ├─ /auth/forgot-password (Email → OTP → New Password)
 │     └─ /auth/biometric-unlock (Face ID / Fingerprint + token refresh)
 │
 ├─[3] Global System Interceptors & States
 │     ├─ Session Expired (/auth/session-expired or modal redirect → clear SecureStore + queryClient.clear() → /auth/login)
 │     ├─ Offline Mode (/offline — Offline Punch Queue buffer + sync when online via NetInfo)
 │     ├─ Maintenance Mode (/system-status?mode=maintenance on HTTP 503)
 │     ├─ Subscription Inactive (/system-status?mode=subscription on HTTP 402)
 │     └─ Force Update (/system-status?mode=update when version < minSupportedVersion)
 │
 └─[4] Authenticated Workspace Shell (/(tabs))
       ├─ Mode = 'employee' → Employee Bottom Navigation (5 Tabs)
       ├─ Mode = 'hr'       → HR Bottom Navigation (5 Tabs, permission-gated)
       └─ Shared Overlays: GlobalCallOverlay + ChatRealtimeProvider + Native formSheets
```

---

## 3. Separate Final Bottom Navigation Structures (Max 5 Tabs Each)

Never cram 15+ modules into the bottom tab bar. Both workspaces strictly adhere to **5 primary tabs** (`app/(tabs)/_layout.tsx` + `components/navigation/liquid-glass-tab-bar.tsx` powered by native `expo-glass-effect` on iOS 26+ and outset Liquid Glass on Android, with swipe navigation and filled active SF Symbols). *(Architectural Note: `app/(tabs)/_layout.tsx` currently uses Expo Router `<Tabs tabBar={LiquidGlassTabBar}>` with a floating `+` quick-action button per prior user `/reanimate` UX requirement; migrating to native `expo-router/native-tabs` `<NativeTabs>` remains optional if strict stock iOS tab bar chrome is ever preferred over the custom Liquid Glass pill dock.)*

### 3.1 Employee Workspace Bottom Navigation (`activeWorkspaceMode === 'employee'`)
| Position | Route Slot | Label | SF Symbol (Default / Selected) | Primary Purpose |
|---:|---|---|---|---|
| 1 | `home` | **Home** | `house` / `house.fill` | Employee Dashboard: Shift & Clock In/Out Bar, 2×2 KPIs, Animated Employee Widgets (`NativeMeMasterHrmsDeck`), Quick ESS Actions, Announcements & Celebrations |
| 2 | `attendance` | **Attendance** | `clock` / `clock.fill` | Live Shift Timer, GPS / Selfie / Field / WFH Punch, Break Tracker, Monthly Attendance Logs, Quick links to Timesheets, Regularizations & Shifts |
| 3 | `requests` | **Requests** | `tray` / `tray.fill` | Unified Action Center: Leave Balances & Applications, Expense Claims, Loans/EWA, Profile Requests + **Team Approvals** segment (shown if Manager `canApprove === true`) |
| 4 | `apps` | **Explore** | `square.grid.2x2` / `square.grid.2x2.fill` | Organized Employee Module Hub: Time & Leave, Pay & Finance, Growth & Career, Workspace & Support, Collaboration & Entitled Core Apps — filtered by `coreModules` & `activeAddons` |
| 5 | `profile` | **Profile** | `person` / `person.fill` | Digital Employee ID & QR Badge, Personal & Bank Info, Profile Change Requests, Workspace Mode Switcher (if HR/Admin), Appearance (Light/Dark/System), Biometric Lock, Security & Logout |

> *Note on Chat & Notifications:* Unread Chat badge & Notifications bell live in the **Home top-right native `HeaderToolbar`** AND inside **Explore / Quick Launcher**, keeping the 5 bottom tabs balanced and predictable.

### 3.2 HR Workspace Bottom Navigation (`activeWorkspaceMode === 'hr'`) — Verified Live Slot Mapping
| Position | Route Slot | Label | SF Symbol (Default / Selected) | Primary Purpose |
|---:|---|---|---|---|
| 1 | `home` | **Dashboard** | `chart.bar` / `chart.bar.fill` | HR Command Center: Headcount, Present/Pending/On-Leave KPIs, Animated HR/Finance/Sales Widget Decks (`NativeHrMasterHrmsDeck`), Live People Operations, Broadcast CTA |
| 2 | `attendance` | **People** | `person.2` / `person.2.fill` | Live Employee Directory (search, List/Grid toggle, Call / Email / Direct Chat actions, Employee Detail `/hr/employees/[id]`) + Live Daily Attendance Roll Call |
| 3 | `requests` | **Approvals** | `checkmark.circle` / `checkmark.circle.fill` | Unified HR Approval Queue with live badge count: Leave Applications, Attendance Regularizations, Overtime, Profile Changes, Expense Claims & EWA (`ApprovalStatusHero` confirmation & status sheets) |
| 4 | `apps` | **Modules** | `square.grid.2x2` / `square.grid.2x2.fill` | Permission & Entitlement-Gated HR Module Hub: Workforce, Payroll & Finance, Talent, Operations, Collaboration (Chat, Company Calendar, Meetings) & Entitled Super-App Suites |
| 5 | `profile` | **Profile** | `person` / `person.fill` | HR Profile & QR Badge, **Switch to My ESS**, Workspace Info, Security, Biometric Lock, Appearance & Logout |

---

## 4. Nested Module Hub & Modal (`formSheet`) Routing Tree

### 4.1 Pushed Stack Screens (Native Stack Header + Swipe-Back)
- **Employee ESS Modules (`/ess/[module]`):**
  - `/ess/smart-punch`, `/ess/timesheet`, `/ess/leave`, `/ess/payroll`, `/ess/ewa` *(addon)*, `/ess/expenses`, `/ess/benefits` *(addon)*, `/ess/performance`, `/ess/training`, `/ess/documents`, `/ess/assets`, `/ess/people`, `/ess/support`, `/ess/lifecycle`, `/ess/recruitment`, `/ess/profile-requests`, `/ess/notifications`
- **HR Modules (`/hr/[module]` — gated by `requireHrPermission(module)`):**
  - `/hr/employees/[id]` *(new dedicated detail screen)*, `/hr/attendance`, `/hr/leave`, `/hr/payroll`, `/hr/recruitment`, `/hr/performance`, `/hr/training`, `/hr/lifecycle`, `/hr/assets`, `/hr/documents`, `/hr/organization`, `/hr/compliance` *(addon)*, `/hr/reports`
- **Shared Productivity & Entitled Core Modules (`/apps/*`, `/chat/*`):**
  - `/chat` (Hub: Chats, Groups, Contacts, Calls), `/chat/[threadId]`, `/chat/info/[threadId]`, `/chat/attachment-viewer`
  - `/apps/calendar` (Year / Month / Day Scroller / All + HR scheduling)
  - `/apps/projects` *(core: `projects`)*, `/apps/leads` *(core: `crm`)*, `/apps/sales` *(core: `commerce`)*, `/apps/tickets` *(core: `support`)*, `/apps/ticket-detail`, `/apps/tasks`, `/apps/reminders`, `/apps/todo`

### 4.2 Native Form Sheets (`presentation: 'formSheet'`, `sheetGrabberVisible: true`)
| Sheet Route | Triggered From | Purpose |
|---|---|---|
| `/sheets/workspace-config` | Login Screen | Tenant slug resolution (`GET /api/v1/auth/public/tenant/resolve`) |
| `/sheets/qr-badge` | Profile & Home | Digital Employee ID & QR Badge |
| `/sheets/calendar-event-form` | Calendar (`+`) | Create/Edit Calendar Event & Meeting (Rooms, Links, Visibility, Recurrence, Shares, Reminders) |
| `/sheets/calendar-event-detail` | Calendar Row Tap | Event Details, Join Video Link, Attendee RSVP, Edit/Cancel/Delete |
| `/sheets/hr-announcement` | HR Dashboard / Org | Broadcast Company Announcement |
| `/sheets/apply-leave` | ESS Leave / Requests | Dedicated Leave Application Sheet (replaces cramped inline form) |
| `/sheets/submit-claim` | ESS Expenses | Expense Claim + Receipt Photo Upload Sheet |
| `/sheets/submit-regularization` | ESS Attendance | Attendance Regularization / WFH / OT Sheet |
| `/sheets/profile-change-request` | Profile / ESS | Verified Profile/Bank Change Request Sheet |
| `/sheets/approval-confirm` | HR / Manager Approvals | Animated `ApprovalStatusHero` Decision Confirmation Sheet with Remarks |
| `/sheets/application-status` | ESS / HR Requests | Animated Application & Approval Status Detail Sheet (`ApprovalStatusHero`) |
| `/sheets/confirm-action` | Profile / Destructive Flows | Floating Rounded Glass Confirmation Popup (Sign Out / Cancel / Destructive) |
| `/sheets/date-picker`, `/sheets/time-picker` | All Date/Time Forms | Native-styled Liquid Glass Calendar Date Picker & 12h/24h Time Picker Popups |
| `/sheets/create-task`, `/create-lead`, `/create-order`, `/create-ticket` | Super-App Modules | Existing native creation sheets (keep) |
| `/chat/media-preview`, `/chat/new-chat`, `/chat/create-group`, `/chat/forward`, `/chat/power-tools`, `/chat/preferences`, `/chat/location-picker`, `/chat/pre-call` | Chat Screens | Existing native chat sheets & staged media preview (keep) |

---

## 5. Desktop-Only Web Routes (40 HR + 8 Employee)

Master-data configuration, bulk CSV imports, statutory register/form builders (CLRA, Form A/B/C/D, PF ECR, ESIC challan), offer/mail/certificate template designers, webhook/API key setup, and biometric DLL diagnostics remain **Web CMS only**. Mobile apps never expose broken stubs for these routes; if deep-linked, mobile displays a clean `"Available on MasterHRMS Web"` info card with a deep link to `https://<slug>.masterhrms.com<route>`.
