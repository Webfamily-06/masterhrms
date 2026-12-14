# MasterHRMS — Screen-Level Mobile UI Specification

> **Phase 6 Deliverable (Verified at HEAD `e6e90435`):** Screen-by-screen UI architecture for all **62 implemented mobile screen routes** (+ **9 layouts/special routes** = 71 files in `mobile-app/app/`), strictly aligned with the **MasterHRMS Root Design Standard** (`Brand Primary`, `Public Sans`, Semantic System Tokens `Color.ios` + `DynamicColorIOS`) and **Native iOS 26+ Liquid Glass (`expo-glass-effect@~58.0.6`) Guidelines** (`AGENTS.md`).

---

## 1. Universal Mobile UI Contract (Applies to Every Screen)

- **Surfaces & Grouping:** Inset grouped sections (`<GroupedSection>` + `<GroupedRow>`) with `borderCurve: 'continuous'`, hairline inset separators, and `Pressable` background press highlight (zero per-row `borderWidth: 1` + shadow card soup, zero `TouchableOpacity` on list rows).
- **Icons:** Strictly `<AppSymbol />` (`expo-symbols` `SymbolView` + Android Material Symbols) with filled selected variants; zero raw emojis, zero decorative sparkles.
- **Modals:** Strictly Expo Router `presentation: 'formSheet'` with `sheetAllowedDetents`, `sheetGrabberVisible: true`, and `<HeaderToolbar>` Cancel/Save actions (zero `<Modal transparent>`).
- **Empty States:** Mandatory `<EmptyState appearance="filled" accent="primary" backdrop="floor" />` with domain-matched animated SVG illustration (`mobile-app/components/empty-states/`).
- **Feedback:** In-place animated state updates + `expo-haptics` (`impactLight`, `notifySuccess`, `notifyError`) + inline validation errors (zero `Alert.alert("Success")`).
- **Dark Mode:** 100% `useAppTheme()` tokens; zero hardcoded `#fff`/`#000`/Tailwind Slate hex values.
- **Responsive Layout:** `useWindowDimensions()` + `flex` only; zero `Dimensions.get()` static widths; keyboard-safe forms using `<KeyboardAwareScrollView>` with `autoComplete`, `textContentType`, `keyboardType`, and `returnKeyType` on every `<TextInput>`.

---

## 2. Pre-Auth, Bootstrap & System State Screens (8 Screens)

| Screen | Nav Location | Header | Layout & Widgets | Actions & Scroll | API Loading & Empty/Error |
|---|---|---|---|---|---|
| **1. Opening Splash** (`index.tsx`) | Root Entry | Hidden (`StatusBar hidden`) | Full-bleed responsive `<OpeningOrbitalStage>`, MasterHRMS gradient display wordmark, primary pill CTA | Single CTA (`Get Started` / `Continue`), auto-advance after hydration | Local SecureStore hydration only; blocks `super_admin` immediately |
| **2. Onboarding (Preserved)** (`onboarding.tsx`) | Pre-Auth Stack | Hidden | 3-slide horizontal paging Lottie showcase (`isometric_data_analysis`, `profile_user_card`, `city_skyline_building`), animated dots | Skip/Back, Continue / Set Permissions; swipeable pager | Static local assets — **DO NOT REBUILD** |
| **3. Device Permissions** (`permissions.tsx`) | Pre-Auth Stack | Hidden | Interactive permission cards (Location, Camera, Notifications, Biometrics) with live OS grant badges | Allow per permission, Continue to Login | Native OS prompts (`expo-location`, `expo-camera`, `expo-notifications`, `expo-local-authentication`) |
| **4. Login & Workspace** (`auth/login.tsx`) | Pre-Auth Stack | Hidden | Orbital Brand Logo hero, Workspace pill selector (opens `/sheets/workspace-config`), floating-label Email & Password inputs, Biometric quick-login button | Sign In CTA, Forgot Password link, Workspace switcher; `KeyboardAwareScrollView` | `POST /api/v1/auth/login`; inline error for invalid credentials or `403 SUPER_ADMIN_MOBILE_ACCESS_DENIED` |
| **5. 2FA OTP Verification** (`auth/otp.tsx`) | Pre-Auth Stack | Native Back | Masked email/TOTP indicator, 6-digit `one-time-code` input, resend countdown | Verify CTA, Resend OTP | `POST /api/v1/auth/verify-otp`; inline error + haptic on wrong code |
| **6. Forgot / Reset Password** (`auth/forgot-password.tsx`) | Pre-Auth Stack | Native Back | 3-step progressive card (Request Email → Verify OTP → Set New Password) | Step CTAs, password visibility toggle | `forgot-password` → `verify-reset-otp` → `reset-password`; inline validation |
| **7. Biometric Unlock** (`auth/biometric-unlock.tsx`) | Lock Gate | Hidden | Brand emblem, user avatar & name, Face ID / Touch ID trigger button, Sign Out fallback | Unlock CTA, Switch Account | Native biometric prompt → `POST /api/v1/auth/refresh` |
| **8. Bootstrap / Offline / System Status** (`loading.tsx`, `offline.tsx`, `system-status.tsx` *(new)*) | System Intercept | Native Header (on Offline) | Animated brand loader during `/auth/me` + `/mobile/bootstrap`; Offline punch buffer card + queued punch list; Maintenance (`503`) / Subscription (`402`) / Session Expired (`401`) clean states | Sync Now (when online), Retry, Log In Again | Runs `auth/me` + `mobile/bootstrap` in parallel; zero fake data on failure |

---

## 3. Employee Workspace Screens (22 Unique Screens)

### 3.1 Primary Employee Tabs (5 Screens)
1. **Employee Home (`(tabs)/home/index.tsx`)**
   - **Header:** Native large-title greeting (`Good Morning, <FirstName>`) + `HeaderToolbar` right actions: Notifications bell (with unread dot), Chat icon (with unread badge), and Workspace Switcher pill (only if `canAccessHr`).
   - **Layout (Vertical `ScrollView`, Pull-to-Refresh):**
     1. *Hero Shift & Punch Card:* Active shift timing, live elapsed work timer, punctuality badge (`On Time` / `Grace` / `Late`), primary `Clock In` / `Clock Out` pill button + GPS/Selfie/WFH mode chip.
     2. *KPI Strip (2×2 compact grid):* Today Hours, Month Hours, Leave Balance, Pending Requests (tabular numerals).
     3. *Animated Employee Widgets (`NativeMeMasterHrmsDeck`):* Attendance Rings + Next Payroll Countdown (lazy-loaded after hero).
     4. *Quick Actions Row (4 tiles):* Apply Leave, Payslips, Expense Claim, Team Chat.
     5. *Today's Schedule & Company Pulse:* Next 2 meetings, Upcoming Holiday, Team Birthday, Latest Announcement (grouped section).
   - **API Sequence:** Priority 1: `GET /api/v1/me/dashboard` → Priority 2 (deferred): `GET /api/v1/me/dashboard/masterhrms-widgets`. *(Remove eager `getDirectory()` call!)*
   - **States:** Dedicated `DashboardSkeleton`; inline retry banner on error; animated `<EmptyState>` per empty section.

2. **Employee Attendance (`(tabs)/attendance/index.tsx`)**
   - **Header:** Native large title `Attendance` + right action `Smart Punch` (Camera/GPS sheet).
   - **Layout:** Live clock & shift status card → Primary Punch & Start/End Break controls → Monthly Summary pill row (On Time / Late / WFH / Absent / Leave) → Quick navigation links (`Timesheets`, `Regularizations`, `WFH & OT`, `My Shifts`) → Scrollable Attendance Log grouped by date.
   - **API Sequence:** `GET /api/v1/me/attendance/break` + `GET /api/v1/me/attendance/records?month=&year=`.
   - **Offline Behavior:** Automatically queues punch to `offlineQueue` when `!isOnline` with clear offline badge.

3. **Employee Requests (`(tabs)/requests/index.tsx`)**
   - **Header:** Native large title `Requests` + `+` toolbar button opening quick-request sheet selector.
   - **Layout:** Sticky `<SegmentedControl>`: `My Leaves` | `Claims & Loans` | `Attendance Req` | *(if Manager `canApprove`)* `Team Approvals (N)`.
   - **Cards & Actions:** Compact status rows with date range, amount/days, color-coded status badge, Cancel action for pending own items, and 1-tap Approve/Reject with comment for Manager Team Approvals.
   - **API Sequence:** Only query the active segment (`enabled: tab === ...`) — zero over-fetching!

4. **Employee Explore / Module Hub (`(tabs)/apps/index.tsx`)**
   - **Header:** Native large title `Explore` + native search input filtering modules instantly.
   - **Layout:** Grouped inset sections strictly filtered by `coreModules` & `activeAddons`:
     - *Time & Leave:* Smart Punch, Timesheets, Leave Hub
     - *Pay & Finance:* Payroll & Payslips, Reimbursements & Loans, EWA *(addon)*, Benefits & ESOPs *(addon)*
     - *Growth & Career:* Performance & OKRs, Training & LMS, Career & Lifecycle, Internal Jobs
     - *Workspace & Support:* Documents & Policies, My Assets, People & Kudos, Helpdesk & POSH *(addon)*
     - *Collaboration & Core Apps:* Team Chat, Calendar, Meetings, To-Do, Reminders, Projects *(core)*, CRM Leads *(core)*, Field Sales *(core)*, Support Tickets *(core)*

5. **Profile & Security (`(tabs)/profile/index.tsx`)**
   - **Header:** Native large title `Profile` + right `QR Badge` icon (`/sheets/qr-badge`).
   - **Layout:** Employee Identity Card (avatar, name, employeeCode, designation, department, reporting manager) → **Workspace Mode Switcher** (`Switch to HR Workspace` — visible ONLY when authorized) → Personal & Employment Details (read-only + `Request Profile Change` action) → App & Security (Appearance `Light | Dark | System`, Biometric Unlock toggle, Offline Punch Buffer, Active Push Devices) → Support & Legal → `Log Out` button (calls `POST /api/v1/auth/logout`, unregisters push token, clears SecureStore & `queryClient.clear()`).

### 3.2 Employee Self-Service Sub-Screens (17 Screens via `/ess/[module]` & Sheets)
- **Leave Hub (`/ess/leave` + `/sheets/apply-leave`):** Balance cards per leave type (Available / Used / Pending) → Segmented tabs (`Applications` | `Balances` | `Team Calendar` | `Comp-Off & Policies`) → `+ Apply Leave` `formSheet` with live date/half-day validation.
- **Payroll, Salary & Tax (`/ess/payroll`):** Latest Net Pay hero card (with optional privacy blur toggle for shoulder-surfing protection!) → Segmented tabs (`Payslips` | `Salary Structure` | `Tax & Form 16`) → Tap payslip to open/share PDF via `expo-sharing`.
- **Earned Wage Access (`/ess/ewa`, addon `earned-wage-access`):** Accrued eligible amount hero card, drawdown request input with live limit validation, request history grouped list.
- **Expenses & Loans (`/ess/expenses` + `/sheets/submit-claim`):** Segmented (`Reimbursements` | `Salary Loans`) → `+ New Claim` sheet with camera/gallery receipt upload via `expo-image-picker`.
- **Benefits & ESOPs (`/ess/benefits`, addon `benefits-admin`):** Enrolled insurance plans, dependent summary, ESOP vesting schedule cards.
- **Timesheets & Regularization (`/ess/timesheet` + `/sheets/submit-regularization`):** Segmented (`Timesheets` | `Regularizations` | `WFH & OT` | `Shifts`).
- **Performance & OKRs (`/ess/performance`):** Active cycle card, Goal progress sliders/list, Appraisal reviews & self-assessment status.
- **Training & LMS (`/ess/training`):** Assigned courses with completion % bars, upcoming sessions, earned certificates.
- **Documents & Policies (`/ess/documents`):** Segmented (`My Vault` | `Policies & Ack` | `Letter Requests` | `Contracts`) with 1-tap policy acknowledgement & NOC/Employment Letter request.
- **My Assets (`/ess/assets`):** Assigned laptops/equipment serials & condition + `+ Request Equipment` sheet.
- **People, Announcements & Kudos (`/ess/people`):** Searchable colleague directory (Call / Email / Direct Chat), company announcements feed, holiday list, peer kudos feed (`engagement-suite` addon).
- **Helpdesk & POSH (`/ess/support`):** IT/HR support tickets list + Confidential POSH Safe Space reporting (`posh-compliance` addon).
- **Lifecycle (`/ess/lifecycle`):** Awards, promotions, transfers, trips, warnings, separation/resignation status.
- **Internal Careers & Onboarding (`/ess/recruitment`):** Internal job openings, scheduled interviews, onboarding checklist items.
- **Profile Change Requests (`/ess/profile-requests` + `/sheets/profile-change-request`):** Pending/approved/rejected profile update audit trail + submit new verified update.
- **Notifications Center (`/ess/notifications`):** Filterable workspace alerts (`All` | `Unread`), tap-to-mark-read and deep-link to source screen.
- **Smart Selfie & Field Punch (`/ess/smart-punch`):** Live GPS lock indicator, geofence distance check, optional camera selfie capture, field-visit note & punch CTA.

---

## 4. HR Workspace Screens (18 Unique Screens)

### 4.1 Primary HR Tabs (4 HR-Specific Tabs + Shared Profile Tab)
1. **HR Dashboard (`hr-home` / `hr/index.tsx`)**
   - **Header:** Native large title `HR Command` + `HeaderToolbar`: Broadcast Announcement (`megaphone`), Calendar (`calendar`), Workspace Switcher (`My ESS`).
   - **Layout:**
     1. *Top KPI Grid (2×2):* Active Headcount, Present Today (%), Pending Approvals (tappable → Approvals tab), Active Payroll Cycle status.
     2. *Animated Widget Suite Switcher (`HR` | `Finance` | `Sales & CRM` — tabs shown strictly if core module enabled):* `NativeHrMasterHrmsDeck` (Workforce Pulse, Who's Out, Leave Queue, Payroll Hold-to-Approve, Onboarding Nudge, Open Roles, Attrition, eNPS, Org Snapshot).
     3. *Urgent Approvals Preview (top 3 pending items with View All link).*
   - **API Sequence:** Priority 1: `GET /api/v1/hr/dashboard` → Priority 2: `GET /api/v1/hr/dashboard/masterhrms-widgets` → Priority 3 (on deck switch): Finance / Sales widget endpoints.

2. **HR Approvals Hub (`hr-approvals`)**
   - **Header:** Native large title `Approvals` + filter badge count.
   - **Layout:** Sticky `<SegmentedControl>` (`All Pending` | `Leaves` | `Attendance` | `Profile Changes` | `Claims & EWA`) → Actionable approval cards showing employee avatar, name, department, request summary, reason, and dual tactile `Approve` / `Reject` buttons (reject opens inline reason prompt; double-decision `409` refreshes cleanly).

3. **HR People & Live Roll Call (`hr-people`)**
   - **Header:** Native large title `People` + segmented toggle (`Directory` | `Live Today`).
   - **Layout:** Debounced server-side search bar (`300ms`) + Department filter chips → Virtualized `@shopify/flash-list` of employees showing avatar, name, designation, employee code, status badge, and quick **Call (`phone`) · Email (`envelope`) · Direct Chat (`bubble`)** buttons → Tapping an employee row pushes `/hr/employees/[id]` (Employee Detail: contact info, attendance summary, leave balance, assigned assets, direct chat/call).

4. **HR Modules Hub (`hr-hub`)**
   - **Header:** Native large title `HR Modules` + instant filter search.
   - **Layout:** Permission- & Add-on-gated inset grouped sections linking to `/hr/[module]` screens + shared `Company Calendar`, `Team Chat`, and `Meetings`.

### 4.2 HR Operations Sub-Screens (14 Screens via `/hr/[module]` & Detail Views)
| Screen | Tabs / Subviews | Primary Mobile Actions | API Endpoints |
|---|---|---|---|
| **Employee Detail** (`/hr/employees/[id]`) *(new)* | Overview · Attendance · Leave · Assets | Call, Email, Direct Chat, View Docs | `GET /api/v1/hr/employees/:id` |
| **HR Attendance & Shifts** (`/hr/attendance`) | Live Today · Records · Regularizations · Overtime · Shifts | Date picker, Approve/Reject Regularizations & OT | `/api/v1/hr/attendance/{live,records,regularizations,overtime,shifts}` |
| **HR Leave Management** (`/hr/leave`) | Applications · Balances · Leave Types · Comp-Off | Status filter, Approve/Reject Leave | `/api/v1/hr/leave/{applications,balances,types,encashment-compoff}` |
| **HR Payroll, Claims & EWA** (`/hr/payroll`) | Payroll Runs · Reimbursements · Loans · EWA · Salary Components | Read-only runs & components, Approve/Reject Reimbursements, Loans & EWA | `/api/v1/hr/payroll/{runs,reimbursements,loans,components}`, `/api/v1/hr/ewa/requests` |
| **HR Recruitment & ATS** (`/hr/recruitment`) | Job Postings · Candidates · Interviews · Offers · Pre-boarding *(addon)* | Filter stage, advance candidate stage, review interview feedback | `/api/v1/hr/recruitment/{job-postings,candidates,interviews,offers}`, `/api/v1/hr/preboarding` |
| **HR Performance** (`/hr/performance`) | Cycles · Reviews · Goals · Appraisals *(addon)* | Filter cycle, inspect employee goal progress & ratings | `/api/v1/hr/performance/{cycles,reviews,goals}`, `/api/v1/hr/appraisals` |
| **HR Training & LMS** (`/hr/training`) | Programs · Sessions · Enrollments | Track session rosters & completion rates | `/api/v1/hr/training/{programs,sessions}` |
| **HR Lifecycle & Exits** (`/hr/lifecycle`) | Resignations · Probation · Trips · Complaints · Transfers/Awards | Approve resignations/trips, mark complaints resolved | `/api/v1/hr/lifecycle/{resignations,probation,trips,complaints}` |
| **HR Assets** (`/hr/assets`) | Registry · Asset Requests | Search inventory, Approve/Reject asset requests | `/api/v1/hr/assets`, `/api/v1/hr/assets/requests` |
| **HR Documents** (`/hr/documents`) | Vault · Contracts · Letter Requests | Approve/issue requested employee letters | `/api/v1/hr/documents`, `/contracts`, `/letters` |
| **HR Organization** (`/hr/organization`) | Company Profile · Branches · Departments · Holidays · Announcements | Edit Company Profile (`PUT /api/v1/company-profile`), Broadcast Announcement (`/sheets/hr-announcement`) | `/api/v1/company-profile`, `/api/v1/hr/organization/*`, `/api/announcements` |
| **HR Compliance & POSH** (`/hr/compliance`) | POSH Cases *(addon)* · Compliance Score | Read-only confidential case monitor & deadline alerts | `/api/v1/hr/posh-compliance/cases`, `/api/v1/compliance/summary` |
| **HR Analytics** (`/hr/reports`) | Workforce KPIs · Attendance · Attrition · AI Insights *(addon)* | Period switcher, read-only visual charts & KPIs | `/api/v1/hr/dashboard`, `/api/v1/smart-reports/summary` |
| **Company Calendar** (`/apps/calendar`) | Day Scroller · Month Grid · 12-Month Year Grid · All | Schedule/Edit/Cancel/Delete Events & Meetings via `formSheet`, Book Rooms, Invite Members | `/api/calendar/*`, `/api/v1/hr/calendar/events` |

---

## 5. Shared Collaboration, Utility Sheets & Entitled Super-App Screens

- **Team Chat (`chat/index.tsx`, `chat/[threadId].tsx`, `chat/info/[threadId].tsx`, `chat/attachment-viewer.tsx`, `chat/media-preview.tsx` + 7 `formSheet`s):** Full 1:1 & Group messaging, swipable media gallery (pinch-zoom, download, react, delete), staged multi-media preview with captions, replies, reactions, voice notes, location sharing (`utils/external-links.ts`), silent background sync, audio/video WebRTC calls with Pre-Call Setup, Android 14/15 `MediaProjectionService` screen sharing, unified Web/Mobile in-call room chat with responsive keyboard tracking, and PiP.
- **Shared Native Utility Sheets (`sheets/{approval-confirm,application-status,confirm-action,date-picker,time-picker,workspace-config,qr-badge,hr-announcement}.tsx`):** Animated `ApprovalStatusHero` confirmation & status detail sheets, floating rounded confirmation popups, calendar date & 12h/24h time pickers, digital QR badge, and HR broadcast sheet.
- **Projects (`apps/projects.tsx` + `sheets/create-task.tsx`), CRM Leads (`apps/leads.tsx` + `sheets/create-lead.tsx`), Field Sales (`apps/sales.tsx` + `sheets/create-order.tsx`), Support Tickets (`apps/tickets.tsx`, `apps/ticket-detail.tsx` + `sheets/create-ticket.tsx`), Tasks/Reminders/To-Do (`apps/tasks.tsx`, `apps/reminders.tsx`, `apps/todo.tsx`):** Entitled strictly via `coreModules` + `mobileBootstrap.enabledModuleKeys`.

**Verified Unique Mobile Screen Total (HEAD `e6e90435`):** **62 implemented screen files** (+ **9 layouts/special routes** = 71 files in `mobile-app/app/`, plus **14 HR sub-modules** inside `hr/[module].tsx` & **17 ESS sub-modules** inside `ess/[module].tsx` = **62 route files / 91 distinct functional views**), consolidating 310 web pages cleanly without desktop clutter or duplicate aliases.
