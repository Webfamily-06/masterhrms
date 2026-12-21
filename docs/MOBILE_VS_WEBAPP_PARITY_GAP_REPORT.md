# MasterHRMS — Side-by-Side WebApp vs. Mobile App Feature, Input & Parity Gap Report

**Date:** 2026-12-18  
**Scope:** Complete forensic comparison of `CMS/` (Next.js WebApp) vs. `mobile-app/` (Expo / React Native) across recent commits (`0c406806` back through `48ab2840`), Core HRMS, Payroll, Hybrid Mail, Unified Calendar, Video Conferencing, Chat, Auth/Onboarding/Paywall, Approvals, CRM, Finance/POS/Procurement, Projects/Tasks, Add-ons/Integrations, UX/Accessibility Laws, and `mobile-app` TypeScript/API health.  
**Execution Mode:** Read-only forensic audit (zero application source files modified).

---

## 1. Executive Summary & Overall Parity Scorecard

While `mobile-app/` has strong native coverage in **Attendance / Smart Selfie Punch**, **Core Leave Application**, **Payslip PDF Viewing & Payroll Suite Execution (22 screens)**, **Unified Chat**, **Public Booking Links**, and **Apple/Google Wallet Employee Badges**, the majority of recent WebApp upgrades (**Hybrid Mail**, **4-Provider Video Conferencing Controls & OAuth**, **Cross-Module Server Email Dialogs**, **Unified Approvals with Permanent Logs & Month/Year Pagination**, **Profile Mode Task/HR Separation**, **Add-on Storefront/Integrations**, and **CRM/ERP Business Workflows**) have **not been reflected in `mobile-app/`**, and several existing mobile screens contain **TypeScript compile errors or broken API contracts**.

| Domain | CMS WebApp | Mobile App | Parity Level | Critical Gaps / Breakages |
|---|---|---|---|---|
| **Compiler & API Client Health (`mobile-app`)** | `npx tsc --noEmit` exits `0` | **`tsc --noEmit` exits `1` (76+ errors)** | **Broken Compile** | 16x `unwrapData` missing fallback arg (`TS2554`), dead copy-pasted JSX in `operations-panels.tsx`, swapped args in `EssManagerHubPanel`, invalid `GroupedRow icon=` prop in `mail.tsx` & HR panels. |
| **Hybrid Mail & Email Accounts** | Full Hybrid Engine, Default Mail free compose, 10 ordered providers + OAuth, 13 module routing prefs, 3-pane reader, attachments, signatures | Legacy 484-line IMAP/SMTP viewer (`apps/mail.tsx`) | **~8%** | No Default Mail (`POST /api/mail/send`), no `From` sender selector, no Gmail/Outlook/Zoho/iCloud flows, no POP3/ports/SSL inputs, no attachments, no rich text, `GroupedRow` TS error, no Mail Preferences or Admin settings. |
| **Unified Calendar & Exports** | 5 views, 12h time, Org TZ, Recurrence + exceptions, Rooms, Conflicts, Multi-reminders, ICS + **Google Calendar CSV** | 5 views, 12h timepicker, Org TZ + modal, Recurrence + exceptions, Rooms, Conflicts, Reminders, ICS + single-event Google Calendar URL | **~82%** | Missing bulk Google Calendar CSV export (`/api/calendar/export/google-csv`), missing general CSV export, missing Meeting Controls (`Waiting Room`, `Mute`, `Video`, `Recording`), missing OAuth connect on mobile, missing external guest email + `MailSenderSelect`. |
| **Video Conferencing & Chat Scheduling** | 4 providers (Zoom, Zoho, Teams, Meet), OAuth flows, Host Dir, 7 meeting controls, External Guests + `MailSenderSelect`, Chat scheduler | `calendar-event-form.tsx` links to marketplace; `HrMeetingsPanel` hardcodes `'zoom'`; `chat/power-tools.tsx` has basic calendar event form only | **~35%** | No Video Provider selection inside Chat `schedule-meeting`; `HrMeetingsPanel` ignores Meet/Teams/Zoho; no OAuth connect in mobile; no meeting controls (`Waiting Room`, `Auto Recording`, `Passcode`, `Mute`). |
| **Profile Mode Switch (`Employee` ⇄ `HR`) & Profiles** | Switching to HR/Employee switches menus, hides personal tasks (`portals: ["me","manager"]`), switches Todos to team scope; HR profile has Account Settings only | Mode switch exists in store, **ignored in `profile/index.tsx` and `apps/tasks.tsx`/`todo.tsx`** | **~35%** | Personal tasks stay visible in HR mode; HR sections remain visible in Profile when switched to ESS mode; missing TOTP 2FA QR setup, Linked Social Accounts, Auth Profile edit/avatar upload, DOB/Tax Regime/Statutory display. |
| **Approvals & Profile Change Requests** | Unified `/inbox/unified`, Profile Changes merged, Permanent Decision Logs, Month/Year split + Pagination, `Approve`/`Reject` (required reason)/`Request Changes` + checklist, Inline Diff | `HrApprovalsPanel`, `requests/index.tsx`, `EssManagerHubPanel`, `profile-change-request.tsx` | **~30%** (Broken Flows) | Approved leaves disappear (`status='pending'`); no permanent decision logs/Month-Year/pagination; rejection remarks optional & **dropped by callers**; `EssManagerHubPanel:61` swaps `id`/`kind`; **Profile Change Request sends `'phone'`/`'bank_details'`/`'personal_info'` -> HTTP 400**; no `tax_identity` fields or `proofMediaId`. |
| **Notifications & Reminders** | Month/Year filter + Pagination, Search, 8 categories, Detail modal w/ Attachment & Acknowledge, synced `dailyEmailSummary`, Reminder Priority & Due Date | `ReanimatedNotificationsCenter` + `apps/reminders.tsx` | **~55%** | No HR notifications route; no search/Month-Year/pagination; `emailDailySummary` key diverges from CMS `dailyEmailSummary`; Reminders quick-add hardcodes `priority: 'HIGH'` and `+24h` (no priority/date pickers). |
| **Auth, Onboarding & Paywall vs Pricing** | Dynamic 6 OAuth providers, PQC seal, Remember Me, Verify Email, 2FA Backup codes, `resetToken`, 4-step Tenant Setup Wizard, 3-plan 3-day trial Pricing | Hardcoded Apple/Google only, plaintext JSON, no Backup code, drops `resetToken`, skips `requiresOnboarding`, 1-plan **7-day** local-only Paywall | **~45%** | Trial duration conflict (Web `3-day` vs Mobile `7-day`); Paywall yearly CTA only schedules local Day-5 reminder with **zero checkout API**; `forgot-password` drops `resetToken`. |
| **Core HRMS & Employee Onboarding** | 5-step Add Employee (~45+ inputs, System ID preview, Edit, CSV Import), Branch/Dept/Desig/Manager/Holiday/Cert CRUD, 14 Attendance pages, 5 Leave pages | 4-step Add Employee (~16 inputs), Read-only ID cards in directory/org, no Edit/Import Employee, dead Attendance JSX | **~40%** | Missing ~30 input fields in `add-employee.tsx` (incl. System ID preview, DOB, Gender, Manager, Shift, Policy, Aadhaar/UAN/ESI/PF, Docs, Login Role); no Edit Employee / CSV Import; Comp-Off/Encashment & Shift Swap actions missing/broken. |
| **Payroll (HR & ESS)** | 39 HR Payroll pages, PDF `Email Payslip` w/ confidential employee-email lock, Bank Top-up, Salaries/Structures/Tax Year-end | 22 Payroll Suite screens + ESS Payslip PDF, Tax, Form 16, EWA, Revision e-sign | **~60%** | Missing 17 Web Payroll routes/pages in native stack; `hr/payroll/payslips/index.tsx` lacks single-payslip `Email Payslip` & `MailSenderSelect`; `ess/payslip/[id]` lacks mail delivery trigger. |
| **Add-ons Storefront & Integrations** | Storefront + Razorpay checkout, 18 Unified Suites, 32 Tenant Integrations, WooCommerce, Google Workspace, HR Enterprise H2H/Tally/Zoho/ChatOps | `HrEnterpriseIntegrationsPanel` only + employee QR Wallet (`qr-badge.tsx`) | **~5%** (Broken API) | **Bug:** `HrEnterpriseIntegrationsPanel:1034` reads `raw.configs` instead of `resData.integrations` & sends `'bank_h2h'` instead of `'bank_h2h_neft'`. Zero Storefront, Razorpay, OAuth Setup, or Tenant Integrations. |
| **CRM, Sales, Finance, POs & POS** | 7 CRM pages + Proposals + `MailSenderSelect`, GST Invoices + PDF Email, Purchases + Email PO, Customers/Suppliers/Products/Warehouse/POS/Accounting | `apps/leads.tsx`, `apps/sales.tsx` (single-item quick POS), `create-lead.tsx`, `create-order.tsx`, 11 Home KPI widgets | **~15%** | Missing Deals Kanban, Contacts, Companies, Campaigns, Proposals, GST Invoice Creator, Email Invoice/PO, Customers, Suppliers, Products, Warehouse, Accounting; `leads` collapses 7 stages to 5; uses OS `openMailComposer`. |
| **Projects, Planning, OKR, Forms, AI & Portals** | 9-tab Projects (`Email Update`, Meetings, Integrations, 5 task views), 15 Planning routes, OKR Tree/360, Statutory Forms + SHA-256, E-Sign, 6 AI Studios, Client/Vendor/Public Portals, 5 Verticals | 6-tab Projects (flat swipe tasks, unused `uploadProjectFile`, hardcoded `'risk'`), `apps/tasks.tsx`, `todo.tsx`, ESS/HR AI Copilot & Governance, `/book/[tenant]/[slug]` | **~20%** | Missing Meetings/Notifications/Integrations tabs, `Email Update` server dialog, Kanban/Timeline/Table views, File upload button in Projects; Planning, Forms, E-Sign Studio, AI Writer/OCR/Advisor, Client/Vendor Portals, Verticals 100% absent. |
| **UX & Accessibility Laws (`.agents/rules/`)** | Applied on new Email/Proposal dialogs (`min-h-[44px] text-base`); legacy ERP tables still compact (`h-9`/`text-xs`) | **Systematic `<44pt` buttons & `14–15pt` inputs** across Lead/Order/Project/Task/Mail/Payslip/Paywall forms | **Needs Remediation** | Widespread `<44pt` chips/buttons (`28–42pt`) and `<16pt` `TextInput`s (`14–15pt`); 29 HR Suite tiles rendered ungrouped (`>7` rule). |

---

## 2. Immediate P0 Mobile Code & API Breakages (Observed Directly)

Running read-only `npx tsc --noEmit` in `mobile-app/` **exited with code 1 (76+ compiler errors)**:

1. **16 Broken API Methods (`TS2554`) in [hrms-api.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/services/hrms-api.ts#L4087-L4449):**  
   `unwrapData<T>(res, fallback)` ([api.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/services/api.ts#L371)) requires **2 arguments**, but 16 methods omit `fallback` (`getMyCareerSkillsProfile` L4087, `getMyWhatsappChat` L4131, `getHrEngagementOverview` L4234, `getHrPeopleAnalyticsOverview` L4261, `askHrPeopleAnalytics` L4267, `getHrAiAgentsOverview` L4276, `getHrSuccessionOverview` L4296, `getHrCompensationWorkbench` L4307, `getHrBenefitsOverview` L4322, `getHrExitIntelligenceOverview` L4335, `getHrFieldMonitoringLive` L4374, `getHrPlantOpsOverview` L4397, `getHrClraOverview` L4417, `getHrPoshCalendarOverview` L4423, `getHrWhatsappBotOverview` L4436, `getHrEnterpriseIntegrationsOverview` L4449).
2. **Dead Uncompiled JSX Blocks in [operations-panels.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/components/hr/operations-panels.tsx#L589-L669):**  
   Orphaned copy-pasted `{tab === 'swaps'}`, `{tab === 'daily-reports'}`, and `{tab === 'verification'}` branches inside `HrApprovalsPanel` (L589–669), `HrLeavePanel` (L1728–1799), and `HrPayrollPanel` (L2707–2776) reference undeclared `swapsQuery`, `swapMut`, `dailyReportsQuery`, and `verificationQuery`.
3. **Swapped Arguments Breaking Team Approvals (`TS2345`) in [manager-and-parity-panels.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/components/ess/manager-and-parity-panels.tsx#L61):**  
   Calls `hrmsApi.actionTeamApproval(vars.kind, vars.id, vars.decision)`, whereas `hrms-api.ts:1658-1673` expects `(id, action, requestKind)`. Sends request kind as the URL `:id` and the record ID as the `action`.
4. **Invalid `GroupedRow` `icon` Prop (`TS2322`) across 5 Files:**  
   [mail.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/app/apps/mail.tsx#L309), `manager-and-parity-panels.tsx`, `enterprise-addon-panels.tsx`, `operations-panels.tsx`, and `talent-org-panels.tsx` pass `icon`, `iconBg`, and `iconColor` props to `<GroupedRow>`, which does not define them in `GroupedRowProps` (only `leading` is valid).
5. **Profile Change Request Guaranteed `HTTP 400` in [profile-change-request.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/app/sheets/profile-change-request.tsx#L16-L22) & [workspace-panels.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/components/ess/workspace-panels.tsx#L1261):**  
   Backend `EmployeeChangeRequestService.normalizeCategory` (`server/src/services/employee-change-request.service.ts:131-139`) only accepts `personal`, `address`, `emergency`, `emergency_contact`, `bank`, `banking`, `statutory`, `tax`, `tax_identity`. Mobile sends `'phone'`, `'bank_details'`, `'personal_info'`, or wraps changes as `{ bank: proposedValue }` via `hrms-api.ts:3276` — rejected by `validateChanges`!
6. **Notification Digest Preference Key Mismatch:**  
   Backend stores `autopilotDailyDigest` (`paydesk-payroll.service.ts:4899`); CMS reads/writes `dailyEmailSummary` (`WorkspaceNotificationCenter.tsx:175-184`); Mobile reads/writes `emailDailySummary` + `autopilotDailyDigest` (`reanimated-notifications-center.tsx:505-534`, `profile/index.tsx:151-174`). Settings toggled on Web vs Mobile silently fail to sync.
7. **Broken Enterprise Bank Export Trigger in [enterprise-addon-panels.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/components/hr/enterprise-addon-panels.tsx#L1034-L1052):**  
   `HrEnterpriseIntegrationsPanel` reads `raw.configs` instead of `resData.integrations` and calls `exportMut.mutate('bank_h2h')` instead of CMS `'bank_h2h_neft'`.
8. **Hardcoded `'zoom'` Provider in [enterprise-addon-panels.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/components/hr/enterprise-addon-panels.tsx#L124-L141):**  
   `HrMeetingsPanel`'s `Provision Room` button hardcodes `providerId: 'zoom'`, ignoring Google Meet, Zoho Meeting, and Microsoft Teams.

---

## 3. Detailed Side-by-Side Parity Audit of Recent WebApp Changes

### 3.1 Hybrid Mail, Default Mail & 10-Provider Setup (`mobile-app/app/apps/mail.tsx` vs. CMS Email Suite)

Recent commits (`0c406806`, `ddb95539`, `48ab2840`, `f98999ff`, `43585fd9`, `4a3be8f2`, `07cefdc5`, `9e6a0067`) transformed WebApp Mail into a full Hybrid Mail ecosystem. **None of these exist on Mobile.**

| Feature / Input / Control | CMS WebApp | Mobile App (`app/apps/mail.tsx` & `hrms-api.ts`) |
|---|---|---|
| **Default Mail (No Add-on Needed)** | `mailbox-client.tsx` shows *"MasterHRMS Default Mail is ready"* + **"Compose via Default Mail"** even with 0 external accounts; routes via `POST /api/mail/send`. | `mail.tsx:175, 282-290` disables Compose (`disabled={!selectedAccountId}`) and blocks the screen with *"No Email Account Connected"*. Zero `/api/mail/*` endpoints exist in `hrms-api.ts`. |
| **Sender Selection (`From` Dropdown)** | `mail-compose-modal.tsx` includes `<MailSenderSelect>` (`GET /api/mail/senders`), shows `REAUTH_REQUIRED` / entitlement status & `"My default"` toggle (`PUT /api/mail/preferences`). | Missing completely. Only sends via `/api/user/email-accounts/:id/send`. |
| **10-Provider Ordered Connection Wizard & OAuth** | `email-provider-presets.ts:81-92` & `email-quick-connect.tsx`: ordered `1.IMAP, 2.POP, 3.Gmail, 4.Outlook, 5.Zoho Mail (.com/.in/.eu/.com.au), 6.GoDaddy, 7.Hostinger, 8.Titan, 9.Yahoo, 10.iCloud (Pre-Booking Coming Soon)` with external-tab OAuth, addon checks, SSL/TLS/STARTTLS, IMAP/POP ports, Zoho/Gmail domain conflict guard, `Test SMTP`, `Send Test Email`, `Disconnect & Sign Out`, `REAUTH_REQUIRED` banners. | `mail.tsx:439-452` has 5 raw `TextInput` fields only: `accLabel`, `accEmail`, `accImapHost` (port hardcoded `993`), `accSmtpHost` (port hardcoded `587`), `accPassword`. No POP3 toggle, no port/security fields, no OAuth flow, no provider presets/icons, no `Disconnect` UI button (even though `hrmsApi.deleteEmailAccount` exists at `hrms-api.ts:4062`), no `Test SMTP`, no `Send Test Email`. |
| **Composer Capabilities** | To, CC, **BCC**, **Rich-text editor** (Bold/Italic/Underline/Font/Color/Highlight/Lists/Links/Tables/Inline Images), **Multiple & Drag-drop Attachments** (up to 5 / 20MB), **Multiple Signatures & Templates**, **Draft Autosave & Recovery**, **Undo Send**, **Schedule Send**, Minimize/Maximize. | Plain `TextInput` fields for `To`, `CC`, `Subject`, plain `multiline` `TextInput` body (`mail.tsx:365-403`). **No BCC, no rich text, no attachments, no signatures, no templates, no drafts autosave, no Undo Send, no Schedule Send.** |
| **Mailboxes, Reader & Actions** | 10+ mailboxes (`Inbox`, `Starred`, `Snoozed`, `Sent`, `Drafts`, `Archive`, `Spam`, `Important`, `Unread`, `All Mail`, `Trash`), `Primary/Updates/Promotions` tabs, custom Folders/Labels/Rules, Sandboxed HTML reader (`EmailHtmlFrame`), inline images & attachment preview/download, Print/Headers, Reply All/Forward, Bulk Select, Pagination, **Convert Email -> Task / Project / CRM Lead / Calendar Event** (with AI cleanly removed). | 4 folders only (`INBOX`, `SENT`, `DRAFTS`, `TRASH` at `mail.tsx:21`), plain text reader only (`textBody || snippet || body` at `mail.tsx:340`), only `Reply` button (no Reply All, Forward, Star, Archive, Spam, Delete, Move, Bulk Select, Attachments, HTML rendering, or Task/Project/CRM conversion). |
| **User Mail Preferences & Tenant Admin Mail Settings** | `/settings/email-accounts` (`MailPreferencesCard`: Preferred Default Sender + 13 per-module overrides); `/tenant/mail-settings` (`tenant-mail-settings.tsx`: Default Sender, Module Routing, Shared Mailboxes, Delivery Logs + Retry, Quota). | **Missing 100%** on Mobile. |

---

### 3.2 Unified Calendar, Exports & Video Conferencing (`apps/calendar.tsx`, `calendar-event-form.tsx`, `chat/power-tools.tsx`, `HrMeetingsPanel`)

Recent commits (`1eb91a2a`, `20007967`, `3774e2a1`, `06c69160`) implemented Stage D & E Calendar parity AND standardized the 4 Video Conferencing add-ons (`Zoom`, `Google Meet`, `Zoho Meeting`, `Microsoft Teams`).

| Capability | CMS WebApp | Mobile App | Gap / Defect |
|---|---|---|---|
| **Views, 12h Timepicker & Timezones** | Month / Week / Day / Year / List views; 12h `TimeSelect12h`; Org Timezone & Event Timezone selector; DST-safe `calendar-timezone.ts`. | Month / Week / Day / Year / Agenda views (`apps/calendar.tsx`); 12h AM/PM `sheets/time-picker.tsx`; `CalendarTimeZoneModal` + `resolveEffectiveTimeZone`. | **Good parity** (except Year view/Agenda filtering differences noted below). |
| **Calendar Exports (iOS `.ics` vs Android Google Calendar)** | `unified-calendar-app.tsx:1188-1330`: **3 global exports** (`Download .ICS`, **`Download Google Calendar CSV`** via `/api/calendar/export/google-csv`, `Export CSV`) + per-event `Export .ics` & `Open in Google Calendar`. | `apps/calendar.tsx:338-359` header icon **only** downloads `.ics` (`/api/calendar/export/ics`). `calendar-event-detail.tsx:633-645` has per-event `.ics` + `Add to Google Calendar` URL. | **Missing Bulk Google Calendar CSV export & CSV export** in `apps/calendar.tsx` header (no Android Google import option at calendar feed level). |
| **4 Meeting Add-ons (Zoom, Zoho Meeting, Teams, Google Meet)** | `MeetingAddonSelector.tsx` + `calendar-event-modal.tsx`: shows 4 standardized addons with Pro/Connect/Ready status, **in-app OAuth Connect / Switch Account popup**, `Built-in / Manual URL` toggle. | `calendar-event-form.tsx:956-988` fetches `/api/video-conferencing/marketplace` chips and calls `Provision Room Link`. `HrMeetingsPanel` (`enterprise-addon-panels.tsx:127`) **hardcodes `providerId: 'zoom'`**. `chat/power-tools.tsx:612-850` has **no meeting add-on selector at all**. | **1)** Chat `schedule-meeting` lacks all 4 video add-ons.<br>**2)** `HrMeetingsPanel` hardcodes `'zoom'`.<br>**3)** Mobile shows `"Connect in Web"` instead of launching OAuth flow. |
| **Meeting Controls (`Waiting Room`, `Mute`, `Recording`, `Passcode`)** | `DEFAULT_MEETING_CONTROLS` (`MeetingAddonSelector.tsx:70-88`): `passcodeProtected`, `customPasscode`, `waitingRoom`, `hostVideo`, `participantVideo`, `muteOnEntry`, `autoRecording` (`none \| local \| cloud`). | `calendar-event-form.tsx` only passes optional `passcodeProtected`; **missing all 7 UI toggles/inputs**. | **Missing all 7 meeting control fields/switches** on Calendar & Chat scheduling sheets. |
| **External Guests & `MailSenderSelect`** | `VideoConferencingSchedulerPanel.tsx` & Booking/Calendar invites allow adding external guest emails + picking `<MailSenderSelect module="calendar" />`. | `calendar-event-form.tsx` only selects internal org employees (`recipientsQuery`); zero external guest email inputs or sender selector. | **Missing external guest invite inputs & mail sender selector.** |

---

### 3.3 Profile Mode Switch (`Employee` ⇄ `HR`), Profiles & Personal Tasks Hiding

| Capability | CMS WebApp | Mobile App | Gap / Defect |
|---|---|---|---|
| **Hide Personal Tasks in HR Mode** | `CMS/src/nav/common-apps.ts:210-245` restricts `"My To-do"` to `portals: ["me", "manager"]`; `unified-todo-app.tsx:818-824` requests `/todos?scope=team` in HR mode. | `apps/tasks.tsx:64-65` (`/api/todos`) and `apps/todo.tsx:69-70` (`/api/v1/me/todo/items`) **do not check `activeWorkspaceMode`** or pass `scope=team`. | **Personal tasks still show in HR Mode** instead of hiding/switching to team tasks. |
| **Profile Mode Respect on Profile Screen** | Switching to HR shows `hr/profile` (Account Settings only, **no personal tasks/ESS shortcuts**); Employee shows `me/profile` (`MyProfileView` 4 tabs: Overview, Personal + DOB + Tax Regime, Statutory masked PAN/Aadhaar/UAN/PF/Bank + Change Request modal, Security). | `(tabs)/profile/index.tsx:128, 488-565` checks `isHrUser(user)` directly and **ignores `activeWorkspaceMode`**. Even in Employee ESS mode, HR users see `"HR Command Hub"` & HR org sections instead of ESS Profile Change Requests (`593`). | **Profile screen breaks Profile Mode Switch isolation.** |
| **Account Security & Profile Edit Inputs** | `PUT /auth/profile` (Name, Email, Mobile, Slug), `POST/DELETE /auth/profile/avatar`, TOTP 2FA QR code + backup codes, `LinkedAccountsCard`, DOB, Tax Regime, masked Statutory IDs. | `profile/index.tsx` & `sheets/my-profile.tsx` lack Auth Profile edit (`PUT /auth/profile`), Avatar upload, TOTP 2FA setup/QR, Linked Social Accounts, DOB/Tax Regime/Statutory fields; `presenceStatus` (`L133, 358-385`) is local React state only (never saved to server). | **Missing 6 account/statutory sections + unpersisted presence status.** |

---

### 3.4 Approvals, Profile Change Requests & Notification Logs

| Feature | CMS WebApp | Mobile App | Gap / Defect |
|---|---|---|---|
| **Unified Approvals Inbox** | `/api/v1/figma-suite/inbox/unified` merges Time Off, Attendance Corrections, Shift Swaps, Payroll Runs, **Profile Change Requests**, Offers & Compliance Alerts in one view (`hr/approvals/page.tsx`). | `HrApprovalsPanel` (`operations-panels.tsx:108`) uses 4 separate queries (`leaves`, `regs`, `profile`, `expenses`) & lacks Payroll Runs, Shift Swaps, Offers, Alerts in Approvals hub (`swaps` JSX at L589 is dead code). | Separate tabs not unified; missing approval types & dead uncompiled code. |
| **Permanent Logs & Month/Year Pagination** | Approved/Rejected items stay visible forever (`decisionLogs` with `decidedBy`, `decidedAt`, `decisionComment`); `MonthYearFilterBar` + `groupItemsByMonthYear` + `TablePaginationBar`. | `HrApprovalsPanel:119` hardcodes `getHrLeaveApplications('pending')`; approved/rejected items **vanish** immediately. **Zero** status filter (`ALL/APPROVED/REJECTED`), **zero** Month/Year filter, **zero** pagination, **zero** permanent decision log metadata. | **Violates core permanent-log & Month/Year pagination requirements.** |
| **Approval Remarks, Reject Validation & Change Requests** | `Reject` requires a non-empty reason; `Request Changes` offers 4 checkboxes (`CHANGE_CHECKLIST_OPTIONS`) + note; Profile Requests show **side-by-side `oldValues` vs `newValues` diff** + approval chain. | `approval-confirm.tsx:335` allows empty rejection; `operations-panels.tsx:418-556` & `requests/index.tsx:138` **discard `(remarks)`**; `EssManagerHubPanel` has **zero remarks sheet** & swaps `id`/`kind` (`L61`); **no `Request Changes` action**; **no Profile Diff view**. | **Multiple broken/dropped mutations & missing diff/reason validation.** |
| **Profile Change Request Form (`me`)** | 5 KPIs, Status/Category/Search filters, structured multi-field forms for `personal` (8 fields), `address` (7), `emergency_contact` (3), `banking` (4), `tax_identity` (`pan`, `aadhaar`, `uan`, `esiNumber`), `proofMediaId`, Save Draft, Edit/Respond to Correction, Cancel (`DELETE`). | `profile-change-request.tsx` has 3 chips (`'phone'`, `'bank_details'`, `'personal_info'`) + 1 `proposedValue` text box + `reason`. **No `address` or `tax_identity`, no structured inputs, no proof attachment, no drafts/cancel/correction flow.** | **Sends invalid categories (`HTTP 400`) & misses almost all structured fields.** |
| **Notifications & Reminders** | Dedicated `hr/notifications` + `me/notifications`, Search, Month/Year filters, Pagination, 8 filter chips, Detail modal w/ Attachment download & `Acknowledge`, Reminder Priority (`LOW/MED/HIGH/URGENT`) + Due Date picker. | No `hr/notifications` route; no Search, Month/Year filters, or Pagination; no standard Detail modal/Attachment/Acknowledge; Reminders quick-add (`apps/reminders.tsx:90-94`) hardcodes `priority: 'HIGH'` & `+24h`. | Missing Month/Year split, pagination, detail/acknowledge, and reminder pickers. |

---

### 3.5 Cross-Module Server Business Email Adoption (`MailSenderSelect` & `ModuleEmailSendDialog`)

In commit `0c406806`, all major WebApp business modules were wired to `sendMail()` with `<MailSenderSelect>` / `<ModuleEmailSendDialog>`:

| Module Flow | WebApp Status | Mobile App Status |
|---|---|---|
| **Webmail Compose (Default Mail)** | `<MailComposeModal>` (`POST /api/mail/send`) | ❌ Missing (`apps/mail.tsx` cannot compose without external mailbox) |
| **CRM Proposals & Contacts** | `SendProposalDialog` & `<ModuleEmailSendDialog module="crm" />` | ❌ Missing Proposals screen; `apps/leads.tsx:592` uses OS `openMailComposer` (no server log or tenant sender) |
| **Finance Invoices & Receipts** | `<ModuleEmailSendDialog module="finance" />` → `POST /api/invoices/:id/send` (PDF attached) *(Note: backend `sendReceipt` on `POST /:id/payments` also lacks UI in both CMS & Mobile)* | ❌ Invoices & Invoice Create missing 100% |
| **Payroll Confidential Payslips** | `POST /payroll/suite/payslips/:id/remind` & `/send` w/ real PDF + `403 CONFIDENTIAL_PAYSLIP_RECIPIENT` + `<ModuleEmailSendDialog lockRecipient />` | ❌ `hr/payroll/payslips/index.tsx` only has Bulk Dispatch channels (`email`/`whatsapp`/`app_push`), no individual `Email Payslip` dialog or sender dropdown |
| **Procurement POs** | `<ModuleEmailSendDialog module="procurement" />` → `POST /api/purchases/:id/send` | ❌ Purchases/POs missing 100% |
| **Helpdesk Tickets** | `<ModuleEmailSendDialog module="helpdesk" />` → `POST /api/helpdesk/tickets/:id/email-update` | ❌ `apps/tickets.tsx` / `ticket-detail.tsx` has comments only; no `Email Requester` |
| **Projects Status Updates** | `<ModuleEmailSendDialog module="projects" />` → `POST /api/projects/:id/send-update` | ❌ `apps/projects/[id].tsx` has chat & share link only; no `Email Update` |
| **Video Conferencing Invites** | `VideoConferencingSchedulerPanel` `<MailSenderSelect module="calendar" />` + ICS invites | ❌ `calendar-event-form.tsx` & `HrMeetingsPanel` lack external guest emails & sender select |
| **HR Training & Performance** | `POST /hr/training/sessions/:id/notify` & `POST /hr/performance/reviews/:id/notify` | ❌ `HrTrainingPanel` & `HrPerformancePanel` are read-only lists |

---

### 3.6 Auth, Onboarding & Paywall vs. Pricing

1. **Login SSO Options (`auth/login.tsx:478-496` vs `UnifiedAuthPage.tsx:126-258`):** Mobile hardcodes only Apple and Google and ignores `/auth/oauth/config` (missing `github`, `microsoft`, `linkedin`, `facebook`).
2. **Missing Auth Inputs & Security Flows:** Mobile Login lacks `Remember me` checkbox and `Verify Email Code` flow + PQC `pqcEnvelope`; Mobile 2FA (`auth/otp.tsx`) lacks Web's 8-character Backup Recovery Code input mode (supported on backend `/api/auth/2fa/verify-login`); `auth/forgot-password.tsx` discards `resetToken` returned by `hrmsApi.verifyResetOtp`.
3. **Tenant Workspace Onboarding Skipped:** `auth/login.tsx:549-589` ignores `res.requiresOnboarding` (`onboarding.tsx` is only a static pre-login intro carousel), whereas CMS routes new tenants to the 4-step Organization/Branding Wizard (`CMS/src/app/(workspace)/onboarding/page.tsx`).
4. **Paywall (`app/paywall.tsx`) vs. Pricing (`pricing.tsx`):**
   - **Trial length contradiction:** Web states **`3-day free trial`** (`pricing.tsx:45,66,88`), while Mobile `paywall.tsx:176,342,404` & `profile/index.tsx:699` advertise **`7-day free trial`**.
   - **Single-plan limit:** Mobile filters down to 1 `Growth` plan (hides `Starter Cloud` and `Enterprise Sovereign`, hides INR/USD toggle, hides headcount slider, hides 15-row feature comparison matrix).
   - **No Checkout API:** Clicking `"Start free trial"` in `paywall.tsx:158-176` only stores a local notification reminder (`scheduleTrialDay5Reminder`) without calling any subscription/upgrade API; Monthly defers to web portal.

---

## 4. Field-by-Field Input Box & Form Comparison (Core HRMS & Business Forms)

### 4.1 Add / Edit / Import Employee (`sheets/add-employee.tsx` vs. `hr/employees/{new,[id]/edit,import}/page.tsx`)

| Form Section | CMS WebApp Fields (`hr/employees/new/page.tsx`) | Mobile App Fields (`sheets/add-employee.tsx`) | Missing on Mobile |
|---|---|---|---|
| **Actions & Lifecycle** | Create (5 steps, auto draft save), **Edit Employee (`/hr/employees/[id]/edit`)**, **CSV Bulk Import (`/hr/employees/import`)** | Create (4 steps) only; `[id].tsx` shows compensation & raise actions only | **No Edit Employee screen; no Bulk CSV Import.** |
| **Step 1: Personal** | `fullName`, **Auto-Preview System Employee ID** (`/hr/employees/system-id/preview` by branch), `email`, **`createLoginAccount` toggle**, **`password`**, **`userRole` select**, `phone`, **`dateOfBirth` picker**, **`gender` select**, **`avatarUrl` upload** | `firstName`, `lastName`, `email`, `phone`, manual free-text `employeeCode` | **Missing System ID sequence preview, Login toggle/password/role, DOB, Gender, Avatar upload.** |
| **Step 2: Employment** | **`branchId` select**, `departmentId` select, **`designationId` dropdown**, **`managerId` select**, **`shiftId` select**, **`attendancePolicyId` select**, `employmentType`, `joinedAt`, **`status` select** | `designation` free text, `departmentId` chips, `employmentType` (`4` chips), `startDate`, **`monthlySalaryText`** + presets | **Missing Branch, Designation catalog select, Reporting Manager, Shift, Attendance Policy, Status select.** |
| **Step 3: Contact** | `address`, `country`, `state`, `district`, `city`, `zipCode`, `bloodGroup`, `maritalStatus`, `emergencyContactName`, `emergencyContactRelationship` + Other, `emergencyContactPhone` | *None (step skipped completely)* | **All 11 Contact, Address, Blood Group, Marital Status & Emergency fields missing.** |
| **Step 4: Bank & Tax** | `bankName`, `bankAccount`, `bankIfsc`, **`bankBranch`**, `salary` + **Annual/Monthly Basis toggle**, `taxRegime`, `pan`, **`aadhaar`**, **`uan`**, **`esiNumber`**, **`pfNumber`**, `pf/esi/pt/tdsEligible` switches, Live Prorated Payslip Preview | `taxRegime`, `workState` (6 hardcoded states `'MH'..'TG'`), `pf/esi/pt/tdsEligible`, `pan`, `bankName`, `bankAccount`, `bankIfsc`, Live Preview | **Missing Salary Annual/Monthly toggle, 22+ states (only 6 chips), `bankBranch`, `aadhaar`, `uan`, `esiNumber`, `pfNumber`.** |
| **Step 5: Docs & Notes** | Multi-row `documents` (`type`, `title`, `documentNumber`, `fileUrl` upload, `expiryDate`), `onboardingNotes` | *None (Step 4 is read-only Review only)* | **All initial Document Uploads & Onboarding Notes missing.** |

### 4.2 Other Core Form Input Gaps

| Screen / Form | Missing Inputs / Options / Values on Mobile |
|---|---|
| **Create Lead** (`sheets/create-lead.tsx` vs `crm/page.tsx`) | Missing **`source`** (`Website`, `Referral`, `LinkedIn`, `Cold Call`, `Email Campaign`, `Trade Show`, `Partner`), missing **`nextFollowUp`** date picker, missing Edit/Delete Lead; `apps/leads.tsx` collapses CMS 7 stages (`lead`, `contacted`, `qualified`, `proposal`, `negotiation`, `won`, `lost`) into 5 and quick-advance omits `'lost'`. |
| **Create Order** (`sheets/create-order.tsx` vs `invoices/create` & `pos/page.tsx`) | Single free-text `itemName *` + `qty` + `price *` only; hardcodes `type: 'pos'`, `discountAmt: 0`, partial payment `Math.round(total/2)`. Missing Customer lookup, multi-line items, product catalog/barcode search, HSN/SAC, CGST/SGST/IGST state GST calculation, discounts, register shifts, and receipts. |
| **Project Detail** (`apps/projects/[id].tsx` vs `projects-addon-workspace.tsx`) | `risks` tab **hardcodes `type: 'risk'`** (cannot create `Issue`, `Assumption`, or `Dependency`); `team` tab shows read-only files list even though `hrmsApi.uploadProjectFile` exists (`L2449`); `tasks` lacks Kanban columns, Gantt Timeline, Table, and Calendar views; missing `Meetings`, `Notifications`, `Integrations`, `Email Update`, and Trash restore. |
| **Apply Leave & Leave Hub** (`sheets/apply-leave.tsx`, `HrLeavePanel`, `EssLeavePanel`) | `apply-leave.tsx` matches well (type, dates, half-day 1st/2nd half, abroad, emergency contact, attachment); **gaps**: `HrLeavePanel` misses **Comp-Off & Leave Encashment** request/approval flows & **Leave Policy CRUD** (CMS `/hr/leave/encashment-compoff`, `/hr/leave/policies`). |
| **Notes & Files** (`EssNotesPanel`, `EssFilesPanel`) | Notes create-only (`title`, `content`; hardcodes `tag: 'general', priority: 'medium'`) — missing **Edit, 7 Tags, Priority, Pin, Star, Trash/Restore, Export**. Files read-only list (`GroupedRow` has **no `onPress`**) — cannot open folders, preview/download, upload, create folders, rename, move, share, view quota, or manage Trash. |
| **Reminders & Tasks** (`apps/reminders.tsx`, `apps/tasks.tsx`) | Reminders quick-add hardcodes `priority: 'HIGH'` and `+24h` (missing **Priority selector** & **Due Date picker**). `tasks.tsx` `'kanban'`/`'Open'` tab only filters `!t.completed` and quick-add has title only (no assignee/due/priority on quick add). |

---

## 5. Platform-Wide Module & Route Coverage Matrix

- **Mobile Payroll (`22` screens under `app/hr/payroll/*` vs `39` CMS pages under `(workspace)/hr/payroll/*`):**  
  Covered: `runs/[id]`, `runs/[id]/bridge`, `disbursements/*`, `payslips` (`index`, `insights`, `template`), `autopilot`, `calendar`, `approvals`, `variable-inputs`, `accounting`, `contractors`, `cost-allocation`, `final-pay`, `off-cycle`, `shift-rules`, `simulator`, `statutory`, `treasury`.  
  **Missing as dedicated Mobile screens (17):** `command-hub`, `setup`, `settings`, `billing`, `bank-accounts`, `bank-accounts/top-up` *(exists only as sheet `bank-top-up.tsx`)*, `compensation` *(via `hr/compensation`)*, `components`, `structures`, `employee-salaries`, `salaries`, `ewa` *(via `HrPayrollPanel` tab)*, `reimbursements-loans` *(via `HrPayrollPanel` tab)*, `forms`, `statutory-programs` (split), `statutory-registers`, `tax` / `tax/year-end`.
- **100% Web-Only Functional Suites (0% on Mobile App):**  
  - **Commerce / ERP (10+ suites):** Invoices & GST Engine, Purchases / POs, Customers, Suppliers, Products/Stock/Transfers, Warehouses, Hardware POS (barcode/QZ thermal/drawer/offline), Accounting 12-tab General Ledger, Budgets/PF/Tax setup in Expenses, Tax Summary/Profit & Loss/Cashflow.
  - **CRM Modules (5):** Deals Kanban, Contacts Directory, Companies, Marketing Campaigns, Proposals/Quotes Builder.
  - **Add-ons & Workspace Admin (10+):** Add-ons Commercial Storefront + Razorpay, Add-on Config (`addons/[slug]`), Video OAuth/Host Setup, Tenant Integrations (32 connectors + WhatsApp Embedded Signup), Google Workspace, WooCommerce, Tenant Dashboard, Tenant System Settings, Workspace RBAC (`/tenant/roles` & user overrides), Tenant Users + Impersonation, Tenant Login History Audit Logs, Platform Support (`/tenant/support`), Mail Settings & Templates.
  - **Advanced Suites (15+):** Planning Studio (15 routes), Statutory Forms + SHA-256 Archive, E-Signature Studio (multi-signer), HR Certificate Designer, OKR Cascading Tree & 360° Appraisals, AI Invoice OCR, AI Writer, AI Business Advisor, Client Portal (`/customer/*` 15 routes), Vendor Portal (`/vendor/*` 10 routes), Industry Verticals (5 routes), Super Admin (36 routes, intentionally blocked by `navigation-registry.ts:203-205`).

---

## 6. UX & Accessibility Law Violations (`.agents/rules/ux-and-accessibility-laws.md`)

1. **Rule 1 (`>= 44px / 44pt` Tap Targets):**  
   CMS's newly built email dialogs (`MailSenderSelect`, `ModuleEmailSendDialog`, `SendProposalDialog`) enforce `min-h-[44px]`. Mobile has widespread violations below `44pt` (`30–42pt`) in `apps/mail.tsx:468` (`height: 42`), `apps/sales.tsx` (`30–40pt`), `apps/leads.tsx` (`30–38pt`), `apps/projects.tsx` (`32–42pt`), `apps/tasks.tsx:237` (`minHeight: 40`), `apps/todo.tsx:253` (`minHeight: 40`), `sheets/task-detail.tsx` (`38–42pt`), `sheets/calendar-event-form.tsx:1614` (`height: 32`), `paywall.tsx` (`32–34pt`), `finance-panels.tsx` (`32–34pt`), `workspace-panels.tsx` (`34–36pt`), and `enterprise-addon-panels.tsx:1063-1064` (`42pt` / `34pt`).
2. **Rule 2 (`>= 16px` Body Text & Text Fields):**  
   Mobile `TextInput`s routinely use `fontSize: 14` (`mail.tsx:469,479-480`, `create-lead.tsx:294,302`, `create-order.tsx:287`, `create-project.tsx:289,297`, `create-task.tsx:455,463`, `sales.tsx`, `leads.tsx`, `projects.tsx`, `tasks.tsx`, `todo.tsx`, `enterprise-addon-panels.tsx:1063`) or `fontSize: 15` (`submit-claim.tsx`, `calendar-event-form.tsx:1569`, `finance-panels.tsx`, `workspace-panels.tsx`), causing iOS Safari zoom/WebView readability degradation and violating the `>= 16px` input rule.
3. **Rule 5 (No Lists Over ~7 Items Without Grouping):**  
   `app/(tabs)/apps/index.tsx:188-216` renders **29 HR Command Hub tiles** inside a single flat ungrouped list, whereas its Employee ESS section properly groups into 4 labeled sub-sections.
4. **Hick's / Von Restorff / Consistency Laws:**  
   `create-lead.tsx` and `create-order.tsx` hide their primary bottom CTA on native (`Platform.OS === 'web'`) relying solely on header checkmarks; `paywall.tsx` creates a trust discrepancy (`7-day` vs CMS `3-day` trial) with no live checkout endpoint.

---

## 7. Prioritized Remediation Roadmap

### Priority 0 — Fix Broken Mobile Compilation & Guaranteed API Failures
1. Fix all 16 single-argument `unwrapData` calls in `mobile-app/services/hrms-api.ts` and remove dead uncompiled `swaps`/`daily-reports`/`verification` branches in `components/hr/operations-panels.tsx`.
2. Fix `<GroupedRow>` `icon=` -> `leading=` across `app/apps/mail.tsx:309`, `manager-and-parity-panels.tsx`, `enterprise-addon-panels.tsx`, `operations-panels.tsx`, and `talent-org-panels.tsx` so `npm run typecheck` passes cleanly.
3. Fix `EssManagerHubPanel` (`manager-and-parity-panels.tsx:61`) swapped arguments `actionTeamApproval(vars.id, vars.decision, vars.kind)` and add a confirmation + required rejection remarks sheet.
4. Fix `sheets/profile-change-request.tsx` & `workspace-panels.tsx:1261` to send canonical categories (`personal`, `address`, `emergency_contact`, `banking`, `tax_identity`) and canonical `changes` field keys (`validateChanges` compliant).
5. Fix `HrEnterpriseIntegrationsPanel` (`enterprise-addon-panels.tsx:1034,1052`) to read `resData.integrations` & pass `'bank_h2h_neft'`.
6. Unify Notification Preference digest key across Server, CMS, and Mobile (`dailyEmailSummary` vs `emailDailySummary`/`autopilotDailyDigest`).

### Priority 1 — Reflect Recent WebApp Upgrades in `mobile-app`
1. **Hybrid Mail Parity (`app/apps/mail.tsx` + `hrms-api.ts`):** Add `/api/mail/*` methods (`senders`, `send`, `preferences`), enable Compose via **MasterHRMS Default Mail** when 0 external accounts exist, add `<From>` sender selector, add BCC/attachments/HTML preview/Reply All/Forward/Star/Delete/Disconnect, and expose the 10-provider quick-connect presets + OAuth browser launch + Zoho regions + iCloud Coming Soon + `REAUTH_REQUIRED` status + Mail Preferences on Profile/Settings.
2. **Module `MailSenderSelect` & Server Emails:** Embed a reusable native `<MailSenderSelect>` in CRM Leads (`leads.tsx`), Helpdesk (`ticket-detail.tsx`), Projects (`projects/[id].tsx`), Payroll Payslips (`payslips/index.tsx` & `ess/payslip/[id].tsx`), and Calendar/Chat meeting invites. *(Also wire `sendReceipt`/`receiptEmail` in CMS `invoices/page.tsx` Record Payment dialog).*
3. **Calendar & 4-Provider Meeting Controls Parity:** Add **Google Calendar CSV** (`/api/calendar/export/google-csv`) and CSV export to `apps/calendar.tsx`; add the 4 meeting provider chips + Meeting Controls (`waitingRoom`, `muteOnEntry`, `hostVideo`, `participantVideo`, `autoRecording`, `passcode`) + external guest emails to `chat/power-tools.tsx` and `calendar-event-form.tsx`; replace hardcoded `'zoom'` in `HrMeetingsPanel`.
4. **Approvals, Profile Change Requests & Mode Separation:**
   - Honor `activeWorkspaceMode` in `(tabs)/profile/index.tsx` and `apps/tasks.tsx`/`todo.tsx` (hide personal tasks & pass `scope=team` in HR mode).
   - Switch `HrApprovalsPanel` & `requests/index.tsx` to unified inbox + **permanent Decision Logs**, Month/Year filters, Pagination, required Rejection reason, forwarded `(remarks)` callback, `Request Changes`, and Profile Diff view.

### Priority 2 — Close Input & Workflow Gaps in Existing Screens
1. Expand `sheets/add-employee.tsx` (System ID preview, Login role/password, DOB, Gender, Branch, Manager, Shift, Policy, Address/Emergency, Aadhaar/UAN/ESI/PF) and add **Edit Employee**.
2. Fix `auth/forgot-password.tsx` (`resetToken`), `auth/otp.tsx` (8-char Backup Codes), `auth/login.tsx` (`Remember Me`, dynamic `/auth/oauth/config`, `requiresOnboarding`), and align `app/paywall.tsx` trial copy (`3-day` vs `7-day`) + wire checkout/subscription flow.
3. Upgrade Reminders (Priority + Due Date), Notes (Edit/Tag/Priority/Pin/Star/Trash), Files (Folder open/Preview/Download/Upload), Lead Create (`source` + `nextFollowUp` + 7 stages), and Project RAID (`Issue`/`Assumption`/`Dependency` selector + `uploadProjectFile` UI trigger).

### Priority 3 — UX & Accessibility Compliance & Missing Suites
1. Upgrade all mobile inputs to `>= 16pt` and tap targets/chips/buttons to `>= 44pt`; group the 29 HR Suite tiles in `apps/(tabs)/apps/index.tsx` into 4–5 labeled categories.
2. Incrementally add mobile Tenant Settings (`tenant-system-settings`), Tenant Audit/Support, Proposals, Invoices, Purchases/POs, and Deals Kanban as product scope requires.
