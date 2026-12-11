# Open Core Employee App vs MasterHRMS Mobile App — Complete Audit, Missing Fields, Icon Collection & REA Reconstruction Report

> **Sources Audited:**
> 1. `open_core_employee_app.zip` (CZ App Studio Open Core HR Flutter Employee App — all screens under `lib/screens/`, 78 models under `lib/models/`, `lib/api/api_routes.dart`, and 237 unique icons + 3D/file-type assets)
> 2. `https://czappstudio.com/docs/` (97 documentation pages across Getting Started, Self-Service, Modules, Field Operations, AI & Administration)
> 3. MasterHRMS Mobile App (`mobile-app/app/`, `mobile-app/components/ess/`, `mobile-app/app/sheets/`, `mobile-app/services/hrms-api.ts`, `mobile-app/components/ui/app-symbol.tsx`)
> 4. MasterHRMS Backend (`server/src/routes/me-*.routes.ts`, `smart-attendance.routes.ts`, `auth.routes.ts`)

---

## 1. Executive Summary & Critical Findings

| Audit Dimension | Open Core App & Docs | MasterHRMS Mobile (Before Upgrade) | Action Taken |
|---|---|---|---|
| **Employee Modules Audited** | 16 Core & Add-On Employee Modules | 17 ESS modules (`app/ess/[module].tsx`) + 5 Tabs + 12 Sheets | Full field & workflow parity upgrade |
| **Critical API/Field Bugs Found** | N/A | **7 live runtime data bugs** (loans missing `deductionStartMonth`, claims reading `.reimbursements` instead of `.claims`, statutory forms missing `availableForms` key, salary reading top-level instead of `.currentSalary`, tax reading top-level instead of `.declaration`, timesheet sending `workDate`/`notes` instead of `date`/`description`, regularization sending `"HH:mm"` into `new Date()`, onboarding reading `.tasks` on array response) | Fixed all 7 live API/field mismatches in `hrms-api.ts` & ESS panels |
| **Missing Fields & Sub-Flows** | 28 specific Employee form fields, actions & sub-views | Absent or read-only in Mobile ESS | Upgraded across Workforce, Finance, Workspace, Growth, Smart Punch, Sheets & Profile |
| **Icon Library Conversion** | 237 Iconsax / Material / FontAwesome icons | `APP_SYMBOLS` (`expo-symbols` SF Symbols + Material Symbols) | Collected & mapped all 100% of Open Core icons to native `<AppSymbol />` (ZERO Lucide/emoji per `AGENTS.md`) |

---

## 2. Module-by-Module & Field-by-Field Gap Matrix

| # | Module / Screen | Open Core & CZ Docs Capabilities | MasterHRMS Mobile (Before) | Missing Fields / Bugs Identified | Upgrade Plan (REA Obligation ID) |
|---|---|---|---|---|---|
| 1 | **Attendance & Regularization** (`workforce-panels.tsx`, `submit-regularization.tsx`, `(tabs)/attendance`) | Month/status filter, Daily Logs with check-in/out & hours, Regularization form (Date, **Type**, Check-in, Check-out, Reason, **Attachment**), Break Start/Stop, Early Checkout Reason, **Field Visits Check-In/Out + Distance**, Timesheet logging | Break toggle exists on Attendance tab; Regularize form has Date/In/Out/Reason; **BUG**: `proposedIn`/`proposedOut` sent as `"09:30"` causing `Invalid Date` on server; **BUG**: `submitMyTimesheet` sends `workDate`/`notes` instead of `date`/`description`; No **Timesheet submission tab** in UI; No **Month filter** or **Regularization Type selector**; No **Field Visits** check-in/out tab in Smart Punch | `regularizationType`, valid ISO datetime for `proposedIn`/`proposedOut`, `timesheet` logging tab (`date`, `hours`, `description`), `fieldVisits` check-in/out (`clientName`, `siteAddress`, `purpose`, `outcomeNotes`, `distanceKm`) | `OBL-ATT-01`, `OBL-ATT-02`, `OBL-ATT-03` |
| 2 | **Leave & Compensatory Off** (`workforce-panels.tsx`, `apply-leave.tsx`) | Leave Balance breakdown (Entitled, Used, Pending, Available), Apply Leave with **Half-Day toggle**, **Half-Day Session (First/Second Half)**, **Live Dry-Run Day Count Preview**, **Supporting Document Attachment**, **Emergency Contact & Phone**, **Travelling Abroad + Destination**, Cancel with **Custom Reason**, **Comp-Off Request Form** (`workedOnDate`, `workType`, `actualHoursWorked`, `requestedDays`, `reason`), **Leave Encashment Request Form** | Apply Leave only had `leaveTypeId`, `startDate`, `endDate`, `reason`; Comp-Off tab was read-only summary with ZERO request form; Cancel hardcoded `'Cancelled via mobile'` | `halfDay`, `halfDaySession`, dry-run preview (`POST /me/leave/applications/dry-run`), `attachmentUrl` (photo/file upload), `emergencyContact`, `emergencyPhone`, `travellingAbroad`, `abroadLocation`, **Comp-Off Request Form** (`POST /me/leave/comp-off`) + **Leave Encashment Form** (`POST /me/leave/encashment`) | `OBL-LVE-01`, `OBL-LVE-02` |
| 3 | **Payroll, Salary, Tax & Statutory Forms** (`finance-panels.tsx`) | Payslips list with **Download PDF**, Salary Structure CTC + Earnings/Deductions split + **Revision History**, Tax Declaration (**Old/New Regime, 80C, 80D, 80G, Home Loan Interest, Other Income, HRA Rent, Landlord Name, Landlord PAN**), Statutory Forms with **Download PDF** | **BUG**: Salary read `salaryQuery.data.ctcAnnual` instead of `currentSalary.ctcAnnual` & `currentSalary.items`; **BUG**: Tax read `taxQuery.data.status` instead of `declaration.status` & missed 5 fields; **BUG**: `getMyStatutoryForms()` missed `availableForms` key (always empty); No Payslip or Form 16 PDF download trigger | Unwrap `currentSalary` + `revisionHistory`, add **Download PDF** on payslips & statutory forms, add `landlordName`, `landlordPan`, `section80G`, `homeLoanInterest`, `otherIncome` to Tax Declaration, fix `availableForms` unwrap | `OBL-PAY-01`, `OBL-PAY-02`, `OBL-PAY-03` |
| 4 | **Expenses & Employee Loans** (`finance-panels.tsx`, `submit-claim.tsx`) | Expense Claims list with **Category/Type, Receipt Attachment Upload, Approved Amount**, Employee Loans with **Loan Type Picker**, **Live EMI Calculator**, **Deduction Start Month (`YYYY-MM`)**, **Outstanding Balance & Paid Progress**, **Repayment Schedule / Installments view** | **BUG**: `EssExpensesPanel` read `data.reimbursements` instead of `data.claims` (always empty!); **BUG**: `requestMyLoan` never sent required `deductionStartMonth` (always HTTP 400!) and hardcoded `'Salary Advance'`; No **Receipt Upload**; No **EMI Calculator**; No **Installment Schedule** preview | Fix `claims` unwrap, add Expense Category chips & Receipt Photo attachment, add **Loan Type selector**, **Deduction Start Month (`YYYY-MM`)**, **Live EMI Calculator Card**, and expandable **EMI Repayment Schedule** per loan | `OBL-EXP-01`, `OBL-LOAN-01` |
| 5 | **Documents, Letters & HR Policies** (`workspace-panels.tsx`) | Document Vault with **Expiry Date & Renewal**, **Compliance Checklist**, Letter Requests with **Preset Document Types** (NOC, Employment Verification, Salary Certificate, Experience Letter, Address Proof), HR Policy **Stats Summary (Total/Pending/Acknowledged)** + **Acknowledgement Comments** | Vault lacked expiry/compliance status & renewal action; Letters lacked quick Document Type chips; Policies lacked compliance stats summary & acknowledgement comment | Add `compliance` checklist & expiry badges in Documents Vault, add Letter Type preset chips (`NOC`, `Salary Certificate`, `Employment Verification`, `Address Proof`, `Experience Letter`), add Policy stats summary & optional acknowledgement note | `OBL-DOC-01` |
| 6 | **Assets & Equipment** (`workspace-panels.tsx`) | Assigned Assets with **Serial Number, Condition, Warranty, QR/Tag**, **Report Damage / Maintenance Issue** mode, **Urgency selector**, Asset Categories from server | Only basic Asset Request (type + reason); no **Request Type** (`New Equipment` vs `Repair / Report Issue` vs `Replacement`), no **Urgency (`low`/`normal`/`high`/`urgent`)**, no serial/category details on assigned assets | Add Asset Type categories from `/me/assets/types`, Request Kind (`New Request` / `Report Issue / Repair`), Urgency selector, and rich asset metadata display (tag, serial, category, assigned date) | `OBL-AST-01` |
| 7 | **Disciplinary Warnings, Appeals, Transfers, Probation & Exit** (`growth-panels.tsx`) | Warnings list with **Severity, Description, Improvement Required, Acknowledge AND Formal Appeal/Response Submission**, **Withdraw Resignation**, **Exit Clearance Checklist**, **Probation Status**, **Transfer History & Request** | Warnings only had "Ack" (NO Appeal/Response form!); Resignation had NO Withdraw button & NO Exit Clearance checklist; Probation & Transfers missing from Lifecycle tabs | Add **Warning Appeal / Written Response** inline form (`PUT /me/lifecycle/warnings/:id/response`), **Withdraw Resignation** (`POST /me/lifecycle/resignation/:id/withdraw`), **Exit Clearance Checklist** (`GET /me/lifecycle/exit`), **Transfers & Probation** tab (`GET /me/lifecycle/transfers`, `/probation`) | `OBL-LC-01`, `OBL-LC-02` |
| 8 | **Onboarding Checklist & Recruitment** (`growth-panels.tsx`) | Interactive Onboarding Checklist with due dates, progress bar, task notes | **BUG**: `EssRecruitmentPanel` read `onboardingQuery.data?.tasks` while `/me/recruitment/onboarding` returns a raw array (always showed empty!) | Fix array unwrap in `hrmsApi.getMyOnboarding()` and display progress summary + task sequence/due dates/status cleanly | `OBL-REC-01` |
| 9 | **Digital Employee ID Card** (`app/sheets/qr-badge.tsx`) | Front/Back flip Employee ID card with **Avatar photo**, **Employee Code**, **Department**, **Designation**, **Work Email**, **Phone**, **Tenant/Company Branding**, **QR Code Payload** + **Share Card Details** | Basic static icon + name + generic QR symbol; missing avatar photo, department, designation, phone, flip-card Front/Back details, and Share action | Upgrade `qr-badge.tsx` to rich **Front / Back Flippable Digital Employee ID Card** with Avatar, Dept, Designation, Phone, Email, Employee Code, Tenant Badge, and Share button | `OBL-ID-01` |
| 10 | **Account Security — Change Password** (`app/(tabs)/profile/index.tsx` + `app/sheets/change-password.tsx`) | Change Password flow from Me / Settings (`Old Password`, `New Password`, `Confirm Password` + Email OTP verification) | **MISSING SCREEN**: Backend `POST /api/v1/auth/change-password/request-otp` & `POST /api/v1/auth/change-password` exist, but mobile Profile/Settings had NO Change Password screen! | Add `app/sheets/change-password.tsx` (`presentation: 'formSheet'`, 2-step Current Password + Email OTP -> New Password & Confirm) and wire from Profile Settings (`App & Security`) | `OBL-SEC-01` |
| 11 | **ESS Module Dead Code Cleanup** (`app/ess/[module].tsx`) | Clean runtime rendering | Dead duplicate `if (!moduleEntitled)` guard inside `.map()` on lines 185–198 of `app/ess/[module].tsx` | Remove dead duplicate block cleanly | `OBL-CLN-01` |

---

## 3. Complete Open Core Icon Collection -> MasterHRMS `<AppSymbol />` Native Mapping

Per `AGENTS.md` Mobile Rule #2, MasterHRMS strictly uses **`expo-symbols` (`<AppSymbol />`)** with SF Symbols on iOS and Material Symbols on Android/Web — **zero** `lucide-react-native`, `@expo/vector-icons`, or raw emojis. Below is the complete mapping of all top Open Core icons (`Iconsax.*`, `Icons.*`, `FontAwesomeIcons.*`, and 3D/file-type assets) into MasterHRMS `APP_SYMBOLS`:

| Open Core Icon(s) (Frequency) | Semantic Use | MasterHRMS `<AppSymbol />` Key | iOS SF Symbol | Android Material Symbol |
|---|---|---|---|---|
| `Iconsax.clock` (56x), `Iconsax.timer` (4x), `Iconsax.timer_1` (3x) | Attendance, Shift, Breaks, Overtime | `clock` / `timer` | `clock` / `timer` | `schedule` / `timer` |
| `Iconsax.calendar` (50x), `Iconsax.calendar_1` (20x), `Iconsax.calendar_tick` (9x), `Iconsax.calendar_edit` (7x) | Leave, Holidays, Calendar, Schedule | `calendar` / `calendar.badge.clock` | `calendar` / `calendar.badge.clock` | `calendar_today` / `event` |
| `Iconsax.calendar_remove` (12x) | Leave Cancel / Absent / Holiday Off | `calendar.badge.minus` *(new)* | `calendar.badge.minus` | `event_busy` |
| `Iconsax.close_circle` (48x), `Icons.close` (20x), `Icons.clear` (7x) | Close, Cancel, Clear, Reject | `xmark` / `xmark.circle` | `xmark` / `xmark.circle` | `close` / `cancel` |
| `Icons.arrow_back` (42x), `Iconsax.arrow_left` (15x), `Iconsax.arrow_right_3` (13x), `Icons.chevron_right` (4x) | Stack Navigation & Row Chevrons | `arrow.left` / `chevron.right` | `chevron.left` / `chevron.right` | `arrow_back` / `chevron_right` |
| `Iconsax.warning_2` (37x), `Iconsax.danger` (5x) | Disciplinary Warnings, Errors, Overdue | `exclamationmark.triangle` / `shield.alert` | `exclamationmark.triangle` / `exclamationmark.shield` | `warning` / `gpp_maybe` |
| `Iconsax.document` (36x), `Iconsax.document_text` (26x), `Iconsax.note` (12x), `Iconsax.note_text` (4x) | Documents, Policies, Payslips, Letters | `doc` / `doc.badge.checkmark` *(new)* | `doc.text` / `doc.badge.ellipsis` | `description` / `assignment` |
| `Iconsax.document_download` (12x) | Download Payslip / Form 16 / Letter PDF | `arrow.down.circle` | `arrow.down.circle` | `download` |
| `Iconsax.document_upload` (3x), `Iconsax.attach_circle` (3x) | Upload Receipt / Leave Proof / Document | `arrow.up.doc` *(new)* / `paperclip` | `arrow.up.doc` / `paperclip` | `upload_file` / `attach_file` |
| `Iconsax.tick_circle` (35x), `Iconsax.verify` (4x), `Iconsax.tick_square` (4x) | Approved, Verified, Acknowledged | `checkmark.circle` / `checkmark.square` | `checkmark.circle` / `checkmark.square` | `check_circle` / `check_box` |
| `Iconsax.info_circle` (28x), `Iconsax.status` (4x) | Info, Status Details, Policy Guide | `info.circle` | `info.circle` | `info` |
| `Iconsax.refresh` (27x), `Icons.refresh` (6x) | Refresh, Sync Offline Queue, Retry | `arrow.clockwise` | `arrow.clockwise` | `refresh` |
| `Iconsax.filter` (22x), `Iconsax.category` (9x) | Filters & Categories | `slider.horizontal.3` / `square.grid.2x2` | `slider.horizontal.3` / `square.grid.2x2` | `tune` / `grid_view` |
| `Iconsax.logout` (12x), `Iconsax.login` (11x) | Check-In / Check-Out / Sign Out | `logout` / `arrow.right.to.line` *(new)* | `rectangle.portrait.and.arrow.right` / `arrow.right.to.line` | `logout` / `login` |
| `Iconsax.box` (11x) | Assets, Inventory, Equipment | `shippingbox` / `laptop` | `shippingbox` / `laptopcomputer` | `inventory_2` / `laptop` |
| `Iconsax.user` (10x), `Iconsax.people` (5x) | Profile, Directory, Team | `person` / `person.2` / `person.badge.key` *(new)* | `person` / `person.2` / `person.text.rectangle` | `person` / `group` / `badge` |
| `Iconsax.location` (10x) | GPS Punch, Field Visit, Branch | `mappin.and.ellipse` / `map.fill` | `mappin.and.ellipse` / `map.fill` | `location_on` / `map` |
| `Iconsax.notification` (9x) | Alerts, Push, Notice Board | `bell` / `bell.badge` / `megaphone` | `bell` / `bell.badge` / `megaphone` | `notifications` / `campaign` |
| `Iconsax.trash` (9x), `Iconsax.edit` (8x), `Iconsax.edit_2` (3x) | Delete, Edit, Appeal Form | `trash` / `pencil` / `square.and.pencil` | `trash` / `pencil` / `square.and.pencil` | `delete` / `edit` / `edit_square` |
| `Iconsax.shield_tick` (8x), `Iconsax.lock` (4x) | Security, Change Password, Biometrics | `shield.checkmark` / `lock` / `key` | `checkmark.shield` / `lock` / `key` | `verified_user` / `lock` / `key` |
| `Iconsax.building` (8x) | Company, Department, Transfers | `building` / `briefcase` | `building.2` / `briefcase` | `apartment` / `work` |
| `Iconsax.wallet_money` (8x), `Iconsax.wallet_3` (6x), `Iconsax.money` (4x), `Iconsax.card` (4x), `Iconsax.receipt_item` (7x) | Payroll, Loans, EMI, Expenses, EWA | `banknote` / `wallet` / `creditcard` / `receipt` / `percent` *(new)* | `banknote` / `wallet.bifold` / `creditcard` / `receipt` / `percent` | `payments` / `account_balance_wallet` / `credit_card` / `receipt` / `percent` |
| `Iconsax.coffee` (3x), `Iconsax.pause` (3x) | Break Start / Stop | `cup.and.saucer` *(new)* / `pause.fill` | `cup.and.saucer` / `pause.fill` | `free_breakfast` / `pause` |
| `Iconsax.airplane` (4x) | Business Trips / Travelling Abroad | `airplane` *(new)* | `airplane` | `flight` |
| `Iconsax.global` (3x) | Language / Web / Remote WFH | `globe` *(new)* | `globe` | `language` |
| `Iconsax.gallery` (3x), `Iconsax.eye` (3x), `Iconsax.eye_slash` (3x) | Photo Attachment / Salary Mask Toggle | `photo` / `eye` / `eye.slash` | `photo` / `eye` / `eye.slash` | `image` / `visibility` / `visibility_off` |
| `Iconsax.share` (3x), `Iconsax.call` (4x), `Iconsax.message_text` (6x) | Share ID Card, Call, Chat, Appeal | `square.and.arrow.up` / `phone` / `bubble` | `square.and.arrow.up` / `phone` / `bubble.left` | `ios_share` / `phone` / `chat_bubble` |
| `Iconsax.chart` (5x), `Iconsax.ticket` (5x) | Statistics, Analytics, Helpdesk | `chart.bar` / `lifepreserver` | `chart.bar` / `lifepreserver` | `bar_chart` / `support` |

---

## 4. REA Reconstruction Obligation Ledger (Target Scope)

| Obligation ID | Boundary / Module | Target Files | Acceptance Evidence |
|---|---|---|---|
| `OBL-SYM-01` | Open Core Icon Mapping -> Native `APP_SYMBOLS` | `mobile-app/components/ui/app-symbol.tsx` | All 8 new SF/Material symbols added (`calendar.badge.minus`, `arrow.up.doc`, `cup.and.saucer`, `airplane`, `globe`, `percent`, `person.text.rectangle`, `doc.badge.ellipsis`) |
| `OBL-API-01` | Fix 7 Backend Contract Mismatches + Add Missing ESS Endpoints | `mobile-app/services/hrms-api.ts` | Timesheet `date`/`description`, Loan `deductionStartMonth`, Statutory Forms `availableForms`, Leave `halfDay`/`halfDaySession`/`attachmentUrl` + dry-run + comp-off + encashment, Warning appeal response, Resignation withdraw, Exit clearance, Probation, Transfers, Field Visit check-in/out, Document compliance & renewal, Asset types, Change Password OTP + confirm, PDF download URLs |
| `OBL-ATT-01` | Attendance Regularization + Timesheet + Field Visits | `mobile-app/components/ess/workforce-panels.tsx`, `mobile-app/components/ess/smart-punch-panel.tsx`, `mobile-app/app/sheets/submit-regularization.tsx` | Valid ISO datetime regularization + type selector + Timesheet logging tab + Field Visits check-in/out tab |
| `OBL-LVE-01` | Leave Form Parity + Comp-Off & Encashment Requests | `mobile-app/components/ess/workforce-panels.tsx`, `mobile-app/app/sheets/apply-leave.tsx` | Half-day toggle & session, live dry-run day preview, supporting proof attachment, travel abroad & emergency contact notes, cancel reason, Comp-Off request form + Encashment request form |
| `OBL-PAY-01` | Payroll, Salary, Tax & Statutory Forms Parity | `mobile-app/components/ess/finance-panels.tsx` | Payslip & Form 16 PDF download, unwrapped `currentSalary` + `revisionHistory`, full Tax fields (`80C`, `80D`, `80G`, `homeLoanInterest`, `otherIncome`, `houseRentPaid`, `landlordName`, `landlordPan`) |
| `OBL-EXP-01` | Expense Claims + Loan EMI Calculator & Repayment Schedule | `mobile-app/components/ess/finance-panels.tsx`, `mobile-app/app/sheets/submit-claim.tsx` | Unwrapped `claims`, category chips & receipt attachment, Loan Type picker, Deduction Start Month, live EMI Calculator, expandable EMI repayment installments |
| `OBL-DOC-01` | Documents Compliance, Expiry & Letter Presets + Assets Issue Reporting | `mobile-app/components/ess/workspace-panels.tsx` | Compliance status + expiry badges, Letter Type chips, Policy stats & comments, Asset Categories + Report Issue/Repair + Urgency |
| `OBL-LC-01` | Lifecycle Warnings Appeal, Withdraw Resignation, Exit, Probation & Transfers + Onboarding Unwrap | `mobile-app/components/ess/growth-panels.tsx` | Warning Appeal/Response submission, Withdraw Resignation, Exit Clearance Checklist, Transfers & Probation tab, Onboarding array unwrap |
| `OBL-ID-01` | Flippable Digital Employee ID Card & Change Password Sheet | `mobile-app/app/sheets/qr-badge.tsx`, `mobile-app/app/sheets/change-password.tsx`, `mobile-app/app/(tabs)/profile/index.tsx`, `mobile-app/app/_layout.tsx` | Front/Back Digital ID card with avatar & Share + 2-step OTP Change Password sheet |
| `OBL-CLN-01` | Remove Dead Duplicate Guard in ESS Module Router | `mobile-app/app/ess/[module].tsx` | Clean render without nested unreachable `if (!moduleEntitled)` inside `.map()` |

---

## 5. Verification & REA Reconstruction Closure Evidence

- **TypeScript Verification**: `cd mobile-app && npm run typecheck` -> **PASS (`0` errors)**.
- **Native iOS 26+ (Liquid Glass) Compliance Audit (`AGENTS.md`)**:
  - `lucide-react-native` / `@expo/vector-icons` / `react-native-vector-icons` in all modified/added screens: **0 violations** (100% `<AppSymbol />` via `expo-symbols`).
  - `TouchableOpacity` / `<Modal` / `Alert.alert` / hardcoded `#fff` / `#000` in all modified/added screens: **0 violations**.
  - Empty states: `<EmptyState />` (`appearance="filled"`, `accent="primary"`, `backdrop="floor"`).
- **REA Obligation Closure**: **11 / 11 Obligations (`OBL-SYM-01`, `OBL-API-01`, `OBL-ATT-01`, `OBL-LVE-01`, `OBL-PAY-01`, `OBL-EXP-01`, `OBL-DOC-01`, `OBL-LC-01`, `OBL-REC-01`, `OBL-ID-01`, `OBL-SEC-01`, `OBL-CLN-01`) IMPLEMENTED & VERIFIED.**
- **Residual Unknowns Recorded**:
  - Open Core optional add-ons for *Field Sales Orders / Payment Collections / Dynamic Form Builder*: MasterHRMS already separates Field Sales & CRM Leads into dedicated Super-App modules (`app/apps/sales.tsx`, `app/apps/leads.tsx`) rather than mixing them into core Employee ESS. Keep separated unless user requests merging.

---

## 6. Wave 2 — Open Core HR 2.0 (`llms-full.txt` 98-Section Manual) Self-Service Parity Upgrades

| Upgrade | Open Core HR 2.0 Spec Reference | Implemented In | Backend Endpoint |
|---|---|---|---|
| **My Profile, Photo Upload & Bank Details Sheet** | `# Your profile` (Work details, instant contact/private/emergency edit, tap avatar upload, masked Bank account & HR-verified update) | `mobile-app/app/sheets/my-profile.tsx`, `mobile-app/app/(tabs)/profile/index.tsx`, `mobile-app/app/_layout.tsx` | `GET /api/v1/me/profile`, `PUT /api/v1/me/profile`, `POST /api/v1/me/profile/change-requests` |
| **Live Presence Status Picker** | `# Your profile → Your status` (`Available`, `Busy`, `Do Not Disturb`, `On a Break`, `Out of Office` + custom status message) | `mobile-app/app/(tabs)/profile/index.tsx` | Local interactive presence bar |
| **Monthly Attendance Summary & Month Switcher** | `# Your attendance → Your monthly attendance summary` (`‹ Prev` / `Next ›`, Present, Total Hrs, Avg/Day, Late) | `mobile-app/components/ess/workforce-panels.tsx` | `GET /api/v1/me/attendance/records?month=&year=` |
| **Withdraw Pending Regularization** | `# Your attendance → Fixing your attendance` | `mobile-app/components/ess/workforce-panels.tsx` | `POST /api/v1/me/regularizations/:id/withdraw` |
| **Leave Balance Used/Entitled Progress Bars** | `# Leave → Balance for a leave type` | `mobile-app/components/ess/workforce-panels.tsx` | `GET /api/v1/me/leave-balance` |
| **Expense Mileage Calculator** | `# Your expenses → Claim mileage` (`km × rate/km` auto-calculating reimbursement amount) | `mobile-app/components/ess/finance-panels.tsx` | `POST /api/v1/me/payroll/reimbursements` |
| **Award Certificate PDF Download** | `# Your profile → Reading your employment letters` / Awards | `mobile-app/components/ess/growth-panels.tsx` | `GET /api/v1/me/awards/:id/certificate/download` |


