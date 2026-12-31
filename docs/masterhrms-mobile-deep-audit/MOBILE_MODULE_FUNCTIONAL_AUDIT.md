# MasterHRMS — All 28 Core (+ Extended) Mobile Modules End-to-End Functional Audit

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Methodology:** Every module was traced end-to-end across **Initiation UI -> Client Validation -> API Service -> Express Route & RBAC -> Business Service -> Prisma DB Persistence -> Notification/Realtime -> Manager/HR Action -> Web <-> Mobile Sync**, rather than judging by UI rendering alone.

---

## Module-by-Module Deep Workflow Audit (All 28 Core Modules)

### 1. Employee Dashboard (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** App bootstrap -> Role/Mode resolution -> Fetch `/v1/me/dashboard` or `/v1/hr/dashboard` -> Render shift/leave/payroll/announcement widgets -> Quick punch / drill-down.
- **What Works:** Dual HR/ESS mode switching (`WorkspaceModeSwitcher`), tenant+user isolated React Query caching, live 3-suite HR/Finance/Sales widget decks, announcements preview.
- **Workflow Breaks & Gaps:**
  - `home/index.tsx:96-114`: Quick-punch fires `captureMode: 'mobile'` with **zero GPS, zero geofence check, zero selfie, and zero offline-queue fallback**.
  - `home/index.tsx:177,499`: Header notification bell count reads stale `meDashQuery` instead of live unread inbox count.
  - `home/index.tsx:420`: HR Live Attendance cards route to broken `talento/attendance-status.tsx` (which fabricates badges from directory employees).
  - `loading.tsx:69-72`: Prefetches dashboard and discards the payload, causing double fetch on Home mount.

### 2. Attendance (`F5 – Broken Functionality`)
- **End-to-End Flow Audited:** Punch mode selection -> GPS/Selfie/IP/QR capture -> Online punch OR Offline queue -> Core `Attendance` creation -> Break start/stop -> History -> HR Live Roll Call -> Web<->Mobile sync.
- **What Works:** Online Office GPS punch (`POST /v1/me/attendance/punch`), break stopwatch (`POST /v1/masterhrms-suite/attendance/breaks/start|stop`), monthly/yearly attendance history (`EssTimesheetPanel`), live Mobile->Web `punch:new` update.
- **Workflow Breaks & Gaps:**
  - **P0 Data Loss (`mobile-superapp.service.ts:1228-1429`):** Primary offline sync (`POST /v1/mobile/sync-offline-punches`) persists ONLY to `Setting(key: KEY_OFFLINE_PUNCHES)` and **never creates `Attendance` or `SmartAttendancePunch` rows**; `_layout.tsx:272-277` wipes the queue without calling `reconcileOfflinePunchSyncV2`.
  - **P0 Policy Bypass (`attendance.service.ts:775-789`):** `AttendanceService.recordPunch` queries non-existent `rawPrisma.ipGroup` & wrong `QrCodeGroup` columns + incompatible QR format, silently breaking IP/QR `BLOCK` enforcement; legacy `/api/attendance/check-in` hardcodes Mumbai `(19.0657, 72.8687)`.
  - **P0 Phantom Selfie & Fake Ring (`attendance/index.tsx:323-328,354-371,531-533`):** `selfie_smart` punches with zero photo; WFH sends `office_gps`; `CircularProgress` hardcodes `0.72` / `0.14`.
  - **P0 Fabricated HR Drilldown (`talento/attendance-status.tsx:43-65`):** Stamps requested status onto first 12 directory staff on empty/non-HR fetch; missing filters for `not_clocked_in` & `clock_out`.
  - **P1 Sync Gap:** `punch:new` not subscribed on mobile (`chat-realtime.ts`), so Web/biometric punches do not live-update Mobile shift state.

### 3. Leave Management (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** View balances -> Dry-run validation (`POST /v1/me/leave/applications/dry-run`) -> Apply full/half-day leave + attachment -> Manager/HR notification -> Approve/Reject (`HrLeavePanel` / `EssManagerHubPanel` / `HrApprovalsPanel`) -> Ledger update -> Post-approval Cancel -> Comp-Off & Encashment -> Web/Mobile sync.
- **What Works:** Balances, live dry-run calculation, half-day 1st/2nd half, leave submission, manager/HR approve/reject with remarks, post-approval cancellation, Comp-Off & Encashment submission & HR approval, Team Calendar.
- **Workflow Breaks & Gaps:**
  - `utils/attachment-picker.ts:2,31`: Document attachment on `apply-leave.tsx` crashes base64 read on Expo SDK 58 (`expo-file-system` instead of `/legacy`), sending raw `file://` URI as `attachmentUrl`.
  - `hrms-api.ts:3923-3924`: `getMyEncashmentCompOff()` swallows 403/500 errors silently.
  - `chat-realtime-provider.tsx:542`: `leave:updated` listener misses `['me-leaves']`, `['ess-leave-balance']`, and `['hr-unified-inbox']`.
  - No edit-pending-leave action, no HR Leave Types/Policies CRUD, no manual balance adjustment.

### 4. Regularisation (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** Apply missed-punch/OT/WFH -> Offset-aware timestamp serialization -> Withdraw pending -> Manager/HR review -> Attendance record reconciliation -> Cache refresh.
- **What Works:** Offset-aware timestamp serialization (`utils/attendance-timestamp.ts`), withdraw pending (`POST .../withdraw`), HR/Manager approve/reject with remarks.
- **Workflow Breaks & Gaps:**
  - `submit-regularization.tsx:65`: Ignores `?mode=overtime` passed from `(tabs)/attendance:666`; `:54` rejects overnight shifts/OT where `endMin <= startMin`.
  - `HrApprovalsPanel` (`operations-panels.tsx:284` vs `L148`): Unified action invalidates `['hr-regularizations']`, leaving `['hr-regs']` stale.

### 5. Shift Management (`F5 – Broken Functionality` [Swap Creation] / `F2` [View & Rules])
- **End-to-End Flow Audited:** View assigned shift -> Request shift swap -> Peer accept/decline -> Manager/HR approval -> Shift allowance rules.
- **What Works:** Viewing shifts (`EssTimesheetPanel`, `HrAttendancePanel`), HR shift swap approval (`PUT /shifts/swaps/:id/manager-action`), full Shift Allowance Rules CRUD (`hr/payroll/shift-rules.tsx`).
- **Workflow Breaks & Gaps:**
  - **P0 Broken Contract (`hrms-api.ts:5960-5968` -> `shifts.routes.ts:490-496`):** `createMyShiftSwap` sends `swapDate` instead of required `shiftDate` (100% HTTP 400) AND no ESS UI exposes shift-swap creation or peer acceptance.
  - `operations-panels.tsx:1940-1953`: HR Attendance renders Approve/Reject buttons even on already-decided swaps.
  - No Shift Master CRUD or visual Roster Planner grid.

### 6. Employee Directory (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** Search colleagues -> Department/role filter -> Contact actions (Call/Email) -> HR Directory -> Org Chart -> Employee 360.
- **What Works:** Paginated HR directory search (`HrEmployeesPanel`), ESS colleague search (`EssPeoplePanel`), interactive Org Chart (`hr/organization/org-chart.tsx`), safe external `tel:`/`mailto:` links.
- **Workflow Breaks & Gaps:**
  - `EssPeoplePanel` (`workspace-panels.tsx:860`): Kudos tab reads wrong key (`kudos`/`wallPosts`/`feed` vs backend `kudosFeed`) -> **always empty**.
  - `org-chart.tsx:214-224`: Hardcodes `62%/16%/22%` pay mix and omits client RBAC guard.
  - No Bulk CSV Import or Org Entity (Branch/Dept/Designation) CRUD.

### 7. Employee Profile (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** View profile -> Biometric PII reveal (30s auto-relock) -> Update direct fields & avatar -> Submit moderated Change Request (bank/address/PAN/Aadhaar) w/ proof -> HR review & diff -> Digital QR ID / Wallet pass.
- **What Works:** `my-profile.tsx` (`PUT /v1/me/profile`, avatar persist, biometric reveal, tax regime toggle, bank IFSC validation), `qr-badge.tsx` (QR ID, Wallet pass + PDF fallback, vCard), `EssProfileRequestsPanel` (withdraw/track), `HrApprovalsPanel` (inline profile diff & revision checklist).
- **Workflow Breaks & Gaps:**
  - `ProfileChangeRequestForm.tsx:309`: Prompts employee to *"Paste Media ID from File Manager"* instead of picking/uploading proof file directly; omits client PAN/IFSC/Aadhaar regex checks.
  - `hr/employees/[id].tsx:321-323,413-429`: Fabricates `0.96x` compa-ratio band and `72%/28%` pay split bars.
  - Missing Linked Social Accounts & Education/Experience/Nominee tabs.

### 8. Payroll & Payslips (`F2 – Partially Functional` [ESS: `F1`, HR Suite: `F2`/`F5`])
- **End-to-End Flow Audited:** Payroll run creation -> Variable inputs -> Overrides & Hold -> Bridge -> Pre-Approval -> Disbursement & Smart Routing -> Payslip dispatch -> Employee view, PDF download, AI Q&A, Tax/POI, Form 16, FBP, Multi-Bank Splits.
- **What Works:** ESS Payslip detail (`ess/payslip/[id].tsx`), PDF download, AI Q&A, Old/New tax + proofs, Form 16, salary revision e-sign, FBP, HR Run detail/bridge/overrides/exports, Smart Routing, Shift Rules, Simulator, Delivery Insights & Nudges.
- **Workflow Breaks & Gaps:**
  - **All 22 HR Payroll screens** omit client `canAccessHrModule(user, 'payroll')` guards.
  - **6 ignored query params** in `paydesk-api.ts` (`variable-inputs` `runId`/`type`, `statutory` `fy`/`month`/`year`, `runs` `months`, `disbursements` `runId`, `treasury` `runId`).
  - `final-pay.tsx` / `paydesk-api.ts:660`: `getFinalPayList()` `unwrapArray` always returns `[]` (double raw fetch); checklist overrides local-only; Exit Pack non-tappable.
  - `calendar.tsx:105,211-225`: Omits `id` -> duplicates `PayCalendar` rows on every save.
  - `runs/index.tsx:169,242,251`: Non-current years fall back to hardcoded `deductions*0.58` & `gross*0.12`.
  - `HrPayrollPanel`: Quick off-cycle creates ₹0 0-employee run (`L2496`); fabricated `OCR 96%` (`L2698`) & `2/3 Paid` (`L2882`).
  - `(tabs)/pay/index.tsx:139-146,247`: Masked `XXXX1234` bank account submitted back on Save; static Skia import risks Web bundle crash.
  - Missing 14+ Web admin/statutory pages (Components/Structures CRUD, Bulk Salary Assign, Statutory Registers, ECR/24Q/Form 16 generation, Year-End Proof Review).

### 9. Expense Management (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** Upload receipt (R2 binary) -> Submit reimbursement claim -> HR review -> Loan/advance request -> HR approval -> Payroll settlement.
- **What Works:** `submit-claim.tsx` binary R2 upload, `EssExpensesPanel` claims & loans submission, `HrPayrollPanel` approval.
- **Workflow Breaks & Gaps:** No edit/cancel pending claims; no receipt preview/download on submitted claims; no EMI installment schedule view; no receipt OCR auto-fill; `actionHrReimbursement` remarks dropped by backend (`hr-payroll.routes.ts:4919`); no Finance GL settlement or Category CRUD.

### 10. Travel & Business Trips (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** Request business trip -> HR approve/reject -> Log itemized trip expenses -> Settlement.
- **What Works:** ESS trip request & list (`EssLifecyclePanel`), HR trip approval (`HrLifecyclePanel`).
- **Workflow Breaks & Gaps:** Missing **per-trip itemized `TripExpenseItem`** logging/viewing (`POST /v1/me/lifecycle/trips/:id/expenses` unused), missing HR **Reject** action with reason, no advance/settlement flow.

### 11. Approvals (`F2 – Partially Functional` / `F5` on Manager Timesheets)
- **End-to-End Flow Audited:** Pending request -> Unified Inbox / Manager Hub -> Inspect diff/remarks -> Approve / Reject / Request Changes -> Permanent Decision Log -> Requester notification & cache sync.
- **What Works:** Unified inbox (`HrApprovalsPanel`), Decision Logs, Month/Year pagination, required Reject remarks, `Request Changes` checklist, inline Profile Diff (`approval-confirm.tsx`), Payroll Pre-Approval.
- **Workflow Breaks & Gaps:**
  - **P1 Role Lockout (`manager-and-parity-panels.tsx:119-122` -> `app/hr/timesheets.tsx:43`):** Non-HR managers are locked out of Team Timesheets approval.
  - `HrApprovalsPanel:284`: Cache key mismatch (`['hr-regularizations']` vs `['hr-regs']`).
  - No Bulk Approve, no Approval Delegation, no Workflow Studio, no realtime approval push.

### 12. Recruitment (`F5 – Broken Functionality` [HR] / `F4` [ESS])
- **End-to-End Flow Audited:** Job posting -> Candidate pipeline stage advance -> Interview scheduling & scorecard -> Offer approval & send -> ESS internal apply.
- **What Works:** ESS internal job browsing & one-tap apply (`EssRecruitmentPanel`); HR read-only viewing of jobs/candidates/interviews/offers.
- **Workflow Breaks & Gaps:**
  - **P0 Fake Local-Only Mutation (`talent-org-panels.tsx:76-123`):** Swiping candidate cards or tapping `"Advance Next Candidate"` updates ONLY local React `stageOverrides` state via `setTimeout(180)` with **ZERO backend API call** — changes vanish on refresh and never sync to Web!
  - Zero HR mutations for job creation, interview scheduling/scorecards, or offer letters; ESS interviews/onboarding/assessments read-only; no employee referrals.

### 13. Onboarding (`F4 – API Connected but Incomplete`)
- **End-to-End Flow Audited:** Pre-boarding case -> AuthBridge BGV & KYC -> Convert to Employee -> 5-Step Employee Onboarding (`add-employee.tsx`) -> Probation -> Company Setup Checklist.
- **What Works:** `add-employee.tsx` 5-step employee creation/edit + live first-payslip preview; `HrPreboardingPanel` order BGV & convert to employee; `HrLifecyclePanel` probation confirm.
- **Workflow Breaks & Gaps:**
  - `company-setup.tsx:439-556`: Only writes flags to `Setting(key='paydesk.onboarding_checklist')` — Step 3 CSV picker never imports employees, Step 5 creates no salary components, Step 6 invites no approvers.
  - `HrPreboardingPanel`: Omits `verifyHrPreboardingKyc` (`hrms-api.ts:6153`) and renders BGV/Convert buttons even on already-converted cases (`L1075-1108`).
  - No 4-step Tenant Workspace Onboarding wizard; ESS onboarding checklist tasks cannot be checked off; `add-employee.tsx` document upload hits SDK 58 base64 bug.

### 14. Task Management (`F1` [Core Tasks] / `F2` [Quick To-Do])
- **End-to-End Flow Audited:** Create folder/task -> Assign/prioritize -> Bucket filtering -> Subtasks/comments/timer -> Complete w/ Undo.
- **What Works:** `apps/tasks.tsx` (buckets, folders, 4-state search, completion + Undo, HR team vs ESS personal scope), `sheets/create-task.tsx`, `sheets/task-detail.tsx` (workload overload hints, subtasks, `@mention`, multipart file upload).
- **Workflow Breaks & Gaps:** `task-detail.tsx:542` attached file rows cannot be tapped to open/download; `apps/todo.tsx` has no edit/delete/priority/due-date and approval items error instead of navigating; no standalone Gantt/Kanban/dependencies/recurring rules.

### 15. Project Management (`F5 – Broken Email Update` / `F2` Overall)
- **End-to-End Flow Audited:** Portfolio -> Create project (manual or AI 4-week planner) -> 5-Tab Workspace (List, Board, Gantt, Activity, Health/RAID) -> Milestones & Invoicing -> Timer -> Email Update -> Share.
- **What Works:** `apps/projects.tsx`, `create-project.tsx` + AI Planner, 5-tab workspace (`project-workspace-tabs.tsx`), Kanban drag/move w/ Undo, milestones/invoicing, risk logging, member invites, active timer.
- **Workflow Breaks & Gaps:**
  - **P0 404 (`apps/projects/[id].tsx:546`):** `ModuleEmailModal` posts to **non-existent `POST /api/projects/:id/email-update`**.
  - `projects/[id].tsx:184`: Shares relative path `/share/project/${token}` instead of full `https://` URL; `L329` shows fake `Lead`/`PM` avatars when members empty.
  - Missing Portfolio/Workload/Capacity/Templates/Analytics views.

### 16. Chat & Communication (`F5 – Broken Sub-Flows` / `F7` Missing Native VoIP & Maps)
- *Full line-by-line forensic report in [CHAT_AND_COMMUNICATION_AUDIT.md](CHAT_AND_COMMUNICATION_AUDIT.md).*
- Core 1:1/group messaging, attachments, and WebRTC work, but broken by: **zero native map SDK**, **static Live Location stub + hidden `livePill`**, **Web->iOS `.webm`/`.m4a` voice playback crash + `duration` vs `durationSeconds`**, **fake `"Transcribe"`**, **permanently empty Group `seenBy`**, **12s refetch wiping paginated history**, **in-thread search not scrolling**, **no-op Disappearing Messages**, **one-way Archive/Restrict**, and **missing iOS CallKit/PushKit (App Store risk) & Android native call/bubble modules**.

### 17. Live Alerts (`F5 – Broken Functionality`)
- *Full 7-root-cause forensic report in [LIVE_ALERTS_WORKFLOW_AUDIT.md](LIVE_ALERTS_WORKFLOW_AUDIT.md).*
- Broken close/dismiss across iOS (`ReanimatedNotificationsCenter` `<Modal>` trap), Android/Web (`BroadcastPopupSheet` ghost overlay + `canGoBack()` dead-end), Backend (`global-notification.service.ts:959,975` perpetual acknowledged banners + `:1215` global `updatedAt` cache-key busting + `:1150` legacy JSON broadcast no-op), `DynamicIslandHost` unclosable capsule, and SOS missing Push/Pusher/Acknowledge/polling.

### 18. Notifications (`F2 – Partially Functional` / `F5` Detail Modal)
- **End-to-End Flow Audited:** Event -> DB notification -> Push/Socket -> Badge -> Inbox -> Read/Unread/Acknowledge/Delete/Clear All -> Deep Link -> Sync.
- **What Works:** 8-category paginated inbox, Month/Year & search filters, swipe read/dismiss, daily email digest preference sync, Expo/FCM push registration.
- **Workflow Breaks & Gaps:** iOS detail modal trap (RC #1); zero foreground realtime `notification:new` listener (`chat-realtime.ts`); `clearAllMutation` fakes success (`Promise.allSettled`); duplicate unused query in `app/ess/[module].tsx:125`; cold-start push auth race (`push-notifications.ts:865-955`); direct APNs fails on server.

### 19. Selfie AI (`F3 – UI Only / Heuristic Stub` & `F5 – Broken Mobile Enroll`)
- *Full 11-criterion forensic report in [SELFIE_AI_IMPLEMENTATION_AUDIT.md](SELFIE_AI_IMPLEMENTATION_AUDIT.md).*
- Zero real AI in runtime (YuNet+SFace dead code; SHA-256 `sandbox_face_v1` + prod replay/bypass bug); Mobile Gallery spoof button; Attendance tab skips camera; Mobile **403 `BIOMETRIC_CONSENT_REQUIRED` deadlock** (zero DPDP consent UI); zero `AuditService` logs; no Mobile HR review queue.

### 20–21. Field Maps & Employee Tracking (`F6/F7` Maps & BG Tracking / `F5` IDOR & Offline Loss)
- *Full 13-criterion forensic report in [FIELD_MAPS_AND_TRACKING_AUDIT.md](FIELD_MAPS_AND_TRACKING_AUDIT.md).*
- Zero native map SDK; zero background GPS tracking (`expo-task-manager`, `UIBackgroundModes: location`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE_LOCATION`); zero live telemetry pinging (`syncOfflineTelemetryBatch` dead code); zero mock-GPS/accuracy checks; random timestamp `deviceUid`; 0 km visit distance bug; **5 P0 horizontal IDORs** in `field-operations.routes.ts`.

### 22. Helpdesk (`F2 – Partially Functional`)
- **End-to-End Flow Audited:** Load taxonomy -> Create ticket w/ attachment -> View SLA & thread -> Reply / Email requester -> Update status -> Close & CSAT.
- **What Works:** `create-ticket.tsx` dynamic taxonomy & multipart upload, `apps/tickets.tsx` swipe triage + SLA countdown, `apps/ticket-detail.tsx` chat thread + `ModuleEmailModal` (verified `/tickets/:id/email-update`), POSH Safe Space reporting.
- **Workflow Breaks & Gaps:** `ticket-detail.tsx` lacks status close/reopen control & reply attachments; `EssSupportPanel` has no ticket thread/reply UI; `hrms-api.ts:3693` dead `/reply` 404 fallback; `getHelpdeskTaxonomy` silent catch (`L3613`); no Knowledge Base, CSAT rating, SLA Policy builder, or Ticket Reports.

### 23. Assets (`F5 – Broken ESS Request` / `F2` HR)
- **End-to-End Flow Audited:** View assigned assets -> Acknowledge handover -> Request asset/repair -> HR approve/reject -> Assign/Return/Maintenance.
- **What Works:** View assigned assets & digital acknowledgement (`EssAssetsPanel`), HR view inventory & approve/reject requests (`HrAssetsPanel`).
- **Workflow Breaks & Gaps:** **P0 100% HTTP 400 (`hrms-api.ts:4230-4240` -> `asset.service.ts:730-748`)**: ESS Asset Request omits required NOT-NULL Prisma columns `categoryName`, `itemName`, `purpose`! No ESS repair/return trigger; HR cannot create/assign/return/maintain/dispose assets; no native QR asset scanner.

### 24. Documents (`F5 – Broken ESS Request` / `F4` HR Read-Only)
- **End-to-End Flow Audited:** Browse vault/Drive -> Upload/Download -> Policy acknowledge -> Request NOC/letter -> HR fulfill/issue -> E-Signature.
- **What Works:** `EssFilesPanel` (full Drive CRUD, upload, download, star, trash/restore/purge, public link), `EssDocumentsPanel` (vault, compliance renew, policy ack, AI policy Q&A).
- **Workflow Breaks & Gaps:** **P0 100% HTTP 400 (`hrms-api.ts:4212-4223` -> `document.service.ts:857-867`)**: ESS Document/Letter Request omits required NOT-NULL Prisma column `purpose`! `HrDocumentsPanel` has 0 mutations; no E-Signature Studio; no File ACL/Versions/Move.

### 25. Performance Management (`F4 – API Connected but Incomplete`)
- **End-to-End Flow Audited:** Set goals/OKRs -> Check-in progress -> 1:1 coaching -> Self-appraisal -> 360° feedback -> Manager rating -> Calibration -> Acknowledge -> Merit/PIP.
- **What Works:** `app/one-on-ones.tsx` (agenda/action items), ESS view goals/cycles & acknowledge finalized review, `HrCompensationPanel` bulk cycle approve.
- **Workflow Breaks & Gaps:** Employees cannot update goal progress, submit self-appraisals, or submit 360° peer feedback; `HrPerformancePanel` & `HrSuccessionSkillsPanel` are 100% read-only (0 mutations); `EssPerformancePanel:34-43` dual-fetches goals redundantly; `HrCompensationPanel` lacks per-proposal inspection before bulk approve.

### 26. Training & Learning (`F4 – API Connected but Incomplete`)
- **End-to-End Flow Audited:** Browse learning plans/courses -> Launch video/article/SCORM -> Complete quiz -> Earn & download certificate -> HR create/enroll/track.
- **What Works:** `EssTrainingPanel` session registration, `app/learning-plans.tsx` interactive quiz start/submit/grade & certificate list.
- **Workflow Breaks & Gaps:** **`learning-plans.tsx:97-115,550-600` has NO SCORM/video/article player** — `"Sync SCORM"` blindly POSTs `completed`/`passed`/`1.0`! `HrTrainingPanel` is 100% read-only; `EssTrainingPanel` doesn't link to `/learning-plans`, call `PATCH .../progress`, or download cert PDFs.

### 27. Reports (`F4 – API Connected but Incomplete`)
- **End-to-End Flow Audited:** Select report/date range/dept -> Fetch live metrics -> Export CSV/Excel/PDF.
- **What Works:** `HrReportsPanel` executive KPIs, `HrPeopleAiPanel` NL workforce Q&A.
- **Workflow Breaks & Gaps:** Zero exportable/downloadable HR or Smart Reports; `talent-org-panels.tsx:1255` hardcodes `94%` Avg Attendance fallback; `getLaborCostReport(12)` sends ignored `?months=12`.

### 28. Settings & Profile Management (`F2` [ESS] / `F3` [HR Roles] / `F5` [Bug Report])
- **End-to-End Flow Audited:** Language/Theme/Presence -> Security (2FA, Change Password, Biometrics) -> Company Profile -> RBAC Roles -> Bug Report -> Sign Out.
- **What Works:** 6-language localization (`en/ta/hi/ml/te/kn`), theme switcher, 2FA TOTP lifecycle (`two-factor-auth.tsx`), 2-step OTP password change (`change-password.tsx`), editable Company Profile (`talento/company-profile`), Workspace Config (`workspace-config.tsx`).
- **Workflow Breaks & Gaps:**
  - `hr/settings/roles.tsx:42-119`: **100% UI-only** static 5-role constant disconnected from DB RBAC.
  - `sheets/bug-report.tsx:76-82`: **P0 native upload crash** on Expo SDK 58 (raw `fetch` FormData) + no list invalidation.
  - `profile/index.tsx:1087`: Log Out bypasses unsynced offline-punch confirmation before wiping `OFFLINE_PUNCH_QUEUE`.
  - `app.json`: Missing `otpauth` in `LSApplicationQueriesSchemes` (breaks iOS authenticator launch) and `android:allowBackup="true"` in `AndroidManifest.xml:42`.
  - Missing Tenant Users/Invites, Add-ons Storefront, Audit Logs, and 32 Integrations config.

### Extended Modules Summary (29–37)
- **Calendar (`F1`):** Strongest parity across 5 views, recurrence, 4-provider video, ICS & public booking; minor physical device QA pending.
- **Hybrid Mail (`F2`):** Multi-account + Default Mail works, but OOO clear bug (`mail.tsx:783-804`), pagination replaces list (`L511`), no WYSIWYG/Rules/Email->Task, native HTML rendered as text.
- **Engagement & Feedback (`F5`):** **`EssFeedbackPanel` 100% HTTP 400** (missing `categoryId`) + missing entitlement gate; **`EssPeoplePanel` Kudos permanently empty** (`kudosFeed`); **`HrEngagementPanel` wrong count/title keys** (`_count.responses` / `rewardItem.title`).
- **Compliance & Plant Ops (`F5`):** **`HrPlantOpsPanel` visitor check-in 100% HTTP 400 + silent fail** (missing `phone` & `purpose`); POSH ICC confidentiality gap on `/overview`.
- **Lifecycle & Offboarding (`F5`):** ESS resignation silently drops `lastWorkingDate`; warning appeal fakes success via `Promise.allSettled`; `app/alumni.tsx` is solid (`F1`).
- **CRM & Field Sales (`F2`):** Leads pipeline works; Sales rows non-tappable & `create-order` single-item hardcoded `type: 'pos'` without catalog/GST.
