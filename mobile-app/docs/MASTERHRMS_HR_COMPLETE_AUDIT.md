# MasterHRMS — Complete HR Workflow Audit (209 Pages)

> Phase 2 Deliverable: Exhaustive source-code audit of all 209 HR portal routes under `CMS/src/app/(workspace)/hr/**/page.tsx`.
> **Audit Status:** Re-verified against HEAD commit `e6e90435` (`CMS/src/app/(workspace)/hr/**/page.tsx` and imported feature components, including `ApprovalStatusCard` added to `/hr/approvals`). **Zero pages skipped (209/209).**

## 1. Executive Audit Summary

- **Total Route Files Audited:** **209** (209/209 = 100% coverage)
- **Unique API Operations Detected:** **733**
- **Route Aliases / Redirects:** **12**
- **Add-on Gated Routes:** **18** (appraisal-cycles, benefits-admin, certificate-studio, clra-management, compensation-planning, earned-wage-access, engagement-suite, exit-intelligence, posh-compliance, preboarding-bgv, smart-attendance, succession-skills, whatsapp-ess-bot, workforce-planning, zoom-meetings)
- **Core Module Requirement:** `hrms` (always entitled on base platform unless overridden by Super Admin)

### Mobile Suitability Classification Breakdown

| Classification | Route Count | Mobile Strategy |
|---|---:|---|
| 1. Mobile Full Screen | 7 | Dedicated primary mobile screen or tab with full native UX |
| 2. Mobile Simplified Screen | 36 | Streamlined mobile-first layout focusing on top daily actions & KPIs |
| 3. Mobile Read-only Screen | 13 | Compact mobile summary / KPI cards / read-only list |
| 4. Modal or Bottom Sheet | 3 | Native Expo Router `presentation: 'formSheet'` flow |
| 5. Nested Tab or Subview | 82 | Segmented tab inside a parent Mobile Module Hub (`hr/[module]` or `ess/[module]`) |
| 6. Desktop-only Configuration | 40 | Complex admin/template/statutory/master-setup — keep on Web CMS (optional deep-link notice) |
| 8. Add-on Restricted | 16 | Shown strictly when tenant add-on entitlement is active in `/api/v1/mobile/bootstrap` |
| 9. Route Alias or Redirect | 12 | Do not create duplicate mobile screen; route directly to canonical target |

## 2. Complete Route-by-Route Inventory (209 Routes)

Every route below was extracted directly from its `page.tsx` and recursively followed local feature components (depth 2).

### Section: Analytics & AI (9 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 1 | `/hr/reports/attendance` | Attendance | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 2 | `/hr/reports/attrition` | Attrition | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 3 | `/hr/reports/headcount` | Headcount | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 4 | `/hr/reports/leave` | Leave & PTO Report | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 5 | `/hr/reports/payroll` | Payroll | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 6 | `/hr/reports/performance` | HR Performance & Appraisal Report | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 2 | Spinner/Loading / Inline empty check / Minimal |
| 7 | `/hr/reports/recruitment` | HR Recruitment & Pipeline Report | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Minimal |
| 8 | `/hr/reports/statutory` | Statutory | reports | 6. Desktop-only Configuration | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 9 | `/hr/reports/training` | Training | reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |

#### `/hr/reports/attendance` — Attendance
- **Source File:** `CMS/src/app/(workspace)/hr/reports/attendance/page.tsx` (8 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** HR Analytics & AI screen (Attendance) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/reports/attrition` — Attrition
- **Source File:** `CMS/src/app/(workspace)/hr/reports/attrition/page.tsx` (8 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** HR Analytics & AI screen (Attrition) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/reports/headcount` — Headcount
- **Source File:** `CMS/src/app/(workspace)/hr/reports/headcount/page.tsx` (8 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** HR Analytics & AI screen (Headcount) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/reports/leave` — Leave & PTO Report
- **Source File:** `CMS/src/app/(workspace)/hr/reports/leave/page.tsx` (395 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** Comprehensive workforce absence analytics, leave allowance utilization, and approval statuses across departments.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Emp ID, Employee, Department, Leave Type, Dates, Days, Reason, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range
- **Buttons & Actions:** Leave Balances, Export CSV
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/leave/types`; `GET /api/v1/leave/requests`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/reports/payroll` — Payroll
- **Source File:** `CMS/src/app/(workspace)/hr/reports/payroll/page.tsx` (8 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** HR Analytics & AI screen (Payroll) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/reports/performance` — HR Performance & Appraisal Report
- **Source File:** `CMS/src/app/(workspace)/hr/reports/performance/page.tsx` (232 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** Live appraisal cycle completion, review ratings distribution, and OKR goal attainment across teams.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Total Reviews, Active Review Cycles, Employee OKRs & Goals, Average Goal Attainment, Employee Appraisal &amp; Review Ledger
- **Tables / Lists & Charts:** Data Table (Employee, Cycle, Reviewer, Rating, Status) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/reviews`; `GET /api/v1/hr/performance/goals`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/reports/recruitment` — HR Recruitment & Pipeline Report
- **Source File:** `CMS/src/app/(workspace)/hr/reports/recruitment/page.tsx` (209 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** Live requisition throughput, applicant funnel stages, scheduled interviews, and offer acceptance rates.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Open Job Postings, Candidates in Funnel, Scheduled Interviews, Job Offers, Candidate Funnel Breakdown
- **Tables / Lists & Charts:** Data Table (Candidate, Email, Position, Source, Stage) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/recruitment/interviews`; `GET /api/v1/hr/recruitment/offers`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/reports/statutory` — Statutory
- **Source File:** `CMS/src/app/(workspace)/hr/reports/statutory/page.tsx` (8 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** HR Analytics & AI screen (Statutory) that renders workspace view.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/reports/training` — Training
- **Source File:** `CMS/src/app/(workspace)/hr/reports/training/page.tsx` (8 lines)
- **Navigation Group:** Analytics & AI → reports (Sub-route / Deep Link)
- **Purpose:** HR Analytics & AI screen (Training) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

### Section: Collaboration (1 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 10 | `/hr/notifications` | Notification Center | notifications | 1. Mobile Full Screen | HR/Admin RBAC | 3 | Skeleton / Inline empty check / Minimal |

#### `/hr/notifications` — Notification Center
- **Source File:** `CMS/src/app/(workspace)/hr/notifications/page.tsx` (285 lines)
- **Navigation Group:** Collaboration → notifications (Sub-route / Deep Link)
- **Purpose:** Comprehensive audit of all administrative alerts, workflow triggers, and enterprise events
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Total Notifications, Unread Alerts, Read Notifications
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** setModuleFilter(tab.key)} >, setUnreadOnly(false)} > All Status ( ), setUnreadOnly(true)} > Unread ( ), markReadMutation.mutate(n.id)} > Mark read, View
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/notifications`; `POST /api/v1/shared/notifications/:param/read` `[CHECK/UNMATCHED]`; `POST /api/v1/shared/notifications/read-all` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Toast + Query Invalidation

### Section: Communication & Content (29 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 11 | `/hr/communications/whatsapp-bot` | WhatsApp Self-Service Bot Console | WhatsApp ESS Bot | 8. Add-on Restricted | addon:`whatsapp-ess-bot` | 9 | Spinner/Loading / Inline empty check / Toast error |
| 12 | `/hr/documents` | Document Center | Documents & Contracts | 2. Mobile Simplified Screen | HR/Admin RBAC | 9 | Skeleton / Inline empty check / Toast error |
| 13 | `/hr/documents/acknowledgements` | Acknowledgments | Documents & Contracts | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 14 | `/hr/documents/categories` | Document Categories | Documents & Contracts | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 15 | `/hr/documents/compliance` | Document Expiry & Compliance Automation | Documents & Contracts | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 16 | `/hr/documents/contract-templates` | Contract Templates | Documents & Contracts | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 17 | `/hr/documents/contract-templates/[id]` | View Contract Template | Documents & Contracts | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Spinner/Loading / Inline empty check / Minimal |
| 18 | `/hr/documents/contract-templates/[id]/edit` | Edit Contract Template | Documents & Contracts | 2. Mobile Simplified Screen | HR/Admin RBAC | 3 | Spinner/Loading / None / Toast error |
| 19 | `/hr/documents/contract-templates/create` | Create Contract Template | Documents & Contracts | 4. Modal or Bottom Sheet | HR/Admin RBAC | 2 | None/Static / None / Toast error |
| 20 | `/hr/documents/contract-types` | Contract Types | Documents & Contracts | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 21 | `/hr/documents/contracts` | Employee Contracts | Documents & Contracts | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 22 | `/hr/documents/document-templates` | Document Templates | Documents & Contracts | 9. Route Alias or Redirect | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 23 | `/hr/documents/employee` | Employee | Documents & Contracts | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 24 | `/hr/documents/letters` | HR Letters Center | Documents & Contracts | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 25 | `/hr/documents/requests` | Requests | Documents & Contracts | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 26 | `/hr/documents/templates` | Document Templates | Documents & Contracts | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 27 | `/hr/documents/templates/[id]` | View Document Template | Documents & Contracts | 6. Desktop-only Configuration | HR/Admin RBAC | 1 | Spinner/Loading / Inline empty check / Minimal |
| 28 | `/hr/documents/templates/[id]/edit` | Edit Document Template | Documents & Contracts | 6. Desktop-only Configuration | HR/Admin RBAC | 3 | Spinner/Loading / None / Toast error |
| 29 | `/hr/documents/templates/create` | Create Document Template | Documents & Contracts | 6. Desktop-only Configuration | HR/Admin RBAC | 2 | None/Static / None / Toast error |
| 30 | `/hr/engagement` | Employee Engagement Suite | Engagement Suite | 8. Add-on Restricted | addon:`engagement-suite` | 6 | Spinner/Loading / Inline empty check / Toast error |
| 31 | `/hr/files` | Close details pane | File Manager | 2. Mobile Simplified Screen | HR/Admin RBAC | 16 | Skeleton / Inline empty check / Error UI + Toast |
| 32 | `/hr/media` | Media Library | Media Library | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 33 | `/hr/meetings` | Meetings, Bookings & Conferencing | Meetings | 1. Mobile Full Screen | HR/Admin RBAC | 18 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 34 | `/hr/meetings/[id]` | No attendees added yet. | Meetings | 2. Mobile Simplified Screen | HR/Admin RBAC | 8 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 35 | `/hr/meetings/action-items` | Action Items | Meetings | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 36 | `/hr/meetings/rooms` | Meeting Rooms | Meetings | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 37 | `/hr/meetings/types` | Meeting Types | Meetings | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 38 | `/hr/profile` | Profile Settings | My Profile | 2. Mobile Simplified Screen | HR/Admin RBAC | 13 | Spinner/Loading / None / Error UI + Toast |
| 39 | `/hr/reports/custom` | Custom Reports | Custom Reports | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |

#### `/hr/communications/whatsapp-bot` — WhatsApp Self-Service Bot Console
- **Source File:** `CMS/src/app/(workspace)/hr/communications/whatsapp-bot/page.tsx` (454 lines) · **Dependencies:** `components/whatsapp/WhatsAppEmbeddedSignupPlugin.tsx`
- **Navigation Group:** Communication & Content → WhatsApp ESS Bot (Direct Sidebar Item)
- **Purpose:** Configure Meta Cloud API / BSP webhooks and test conversational leave, attendance, payslip, Form 130, helpdesk, and manager approval flows.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Live WhatsApp ESS Sandbox Simulator, BSP / Meta Cloud Webhook Settings, Recent WhatsApp Bot Audit Log
- **Tables / Lists & Charts:** Data Table (Employee, Inbound Message, Intent, Status, Time) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2)
- **Buttons & Actions:** Open Marketplace, refetch()}>Retry, Copy, refetch()}> Retry, Sync WABA, Configure Meta Embedded Signup, Configure in Super Admin
- **Forms & Inputs:** Simulate Inbound Message As Employee, Provider Adapter, Display Bot Phone, Verify Token, Phone Number ID, WhatsApp Business Account ID (WABA), Permanent System User Access Token, Webhook Callback URL
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/whatsapp-bot/overview`; `PUT /api/v1/hr/whatsapp-bot/config`; `POST /api/v1/hr/whatsapp-bot/simulate`; `GET /api/v1/whatsapp/embedded-signup/config?scope`; `POST /api/v1/whatsapp/embedded-signup/complete`; `POST /api/v1/whatsapp/embedded-signup/manual-connect`; `POST /api/v1/whatsapp/embedded-signup/sync`; `POST /api/v1/whatsapp/embedded-signup/test`; `POST /api/v1/whatsapp/embedded-signup/disconnect`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `whatsapp-ess-bot` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents` — Document Center
- **Source File:** `CMS/src/app/(workspace)/hr/documents/page.tsx` (1301 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`, `components/humanizen/hz-document-review-drawer.tsx`
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Store, publish, organize, and track employee acknowledgments for official HR policies and documents.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Categories, Upload Document, Clear Filters, setPage(pNum)} >, = totalPages} onClick= > Next », setFormOpen(false)} > Cancel, setStatusTarget(null)}> Cancel, setViewTarget(null)}> Close, setDeleteTarget(null)}> Cancel, signOffMutation.mutate(ap.role)}> Sign (+1 more)
- **Forms & Inputs:** Description, Effective Date, Expiry Date, Audience Access Policy, Folder Retention Policy (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Update Document Status, Delete Document · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/categories`; `PUT /api/v1/hr/documents/:param`; `POST /api/v1/hr/documents`; `PATCH /api/v1/hr/documents/:param/status`; `DELETE /api/v1/hr/documents/:param`; `POST /api/v1/hr/documents/:param/download`; `GET /api/v1/figma-suite/documents/:param/workspace`; `POST /api/v1/figma-suite/documents/:param/markup`; `POST /api/v1/figma-suite/documents/:param/signoff`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/acknowledgements` — Acknowledgments
- **Source File:** `CMS/src/app/(workspace)/hr/documents/acknowledgements/page.tsx` (1189 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Track employee acknowledgments for HR documents.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Date/Range
- **Buttons & Actions:** Assign Document, Filters, setPage(pNum)} >, = totalPages} onClick= > Next », setAssignOpen(false)} > Cancel, setEditTarget(null)} > Cancel, setViewTarget(null)}> Close, setAckTarget(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Due Date, Note, Acknowledgment Note
- **Modals / Dialogs & Tabs:** **Modals:** Assign Document for Acknowledgment, Edit Document Acknowledgment, Acknowledgment Details, Acknowledge Document, Delete Acknowledgment · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/acknowledgements`; `GET /api/v1/hr/documents`; `GET /api/v1/hr/employees?limit`; `POST /api/v1/hr/documents/acknowledgements`; `PUT /api/v1/hr/documents/acknowledgements/:param`; `PATCH /api/v1/hr/documents/acknowledgements/:param/acknowledge`; `DELETE /api/v1/hr/documents/acknowledgements/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/categories` — Document Categories
- **Source File:** `CMS/src/app/(workspace)/hr/documents/categories/page.tsx` (581 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Organize HR documents into categories.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Status
- **Buttons & Actions:** Cancel, startEdit(cat)} >, setDeleteTarget(cat)} >, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description, Mandatory Category
- **Modals / Dialogs & Tabs:** **Modals:** Delete Document Category · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/categories`; `PUT /api/v1/hr/documents/categories/:param`; `POST /api/v1/hr/documents/categories`; `PATCH /api/v1/hr/documents/categories/:param/status`; `DELETE /api/v1/hr/documents/categories/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/compliance` — Document Expiry & Compliance Automation
- **Source File:** `CMS/src/app/(workspace)/hr/documents/compliance/page.tsx` (637 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Real-time monitoring of workforce mandatory credentials, upcoming expiry milestones, and renewal audits.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Department, Workforce, Mandatory Obligations, Compliant, Expired / Missing, Compliance Rate, Employee, Document (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Date/Range, Department
- **Buttons & Actions:** Refresh Status, setSelectedDocForRenew(null)}> Cancel, setSelectedDocForReject(null)}> Cancel
- **Forms & Inputs:** Document File Name, Document Storage URL, New Expiry Date, Renewal Notes (Optional), Rejection Reason (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** All Actionable, Urgent (&le; 7d), &le; 15 Days, &le; 30 Days, Expired
- **API Endpoints:** `GET /api/v1/documents/compliance/summary`; `GET /api/v1/documents/compliance/expiring`; `POST /api/v1/documents/:param/verify`; `POST /api/v1/documents/:param/reject`; `POST /api/v1/documents/:param/renew`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/contract-templates` — Contract Templates
- **Source File:** `CMS/src/app/(workspace)/hr/documents/contract-templates/page.tsx` (735 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Reusable templates for generating employee contracts.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Contract Type, Variables, Clauses, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Filters, setPreviewItem(tpl)} >, openGenerate(tpl)} >, toggleStatusMutation.mutate(tpl)} >, setDeleteTarget(tpl)} >, = totalPages} onClick= > Next », setGenerateItem(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Delete Contract Template · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/contract-templates`; `GET /api/v1/hr/documents/contract-types`; `PATCH /api/v1/hr/documents/contract-templates/:param/status`; `DELETE /api/v1/hr/documents/contract-templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/contract-templates/[id]` — View Contract Template
- **Source File:** `CMS/src/app/(workspace)/hr/documents/contract-templates/[id]/page.tsx` (192 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Preview the content and details of this contract template.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/contract-templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/documents/contract-templates/[id]/edit` — Edit Contract Template
- **Source File:** `CMS/src/app/(workspace)/hr/documents/contract-templates/[id]/edit/page.tsx` (251 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Update the content and settings of this contract template.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/contract-templates/:param`; `GET /api/v1/hr/documents/contract-types`; `PUT /api/v1/hr/documents/contract-templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/contract-templates/create` — Create Contract Template
- **Source File:** `CMS/src/app/(workspace)/hr/documents/contract-templates/create/page.tsx` (227 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Build a new reusable contract template.
- **Mobile Classification:** **4. Modal or Bottom Sheet**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/contract-types`; `POST /api/v1/hr/documents/contract-templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/contract-types` — Contract Types
- **Source File:** `CMS/src/app/(workspace)/hr/documents/contract-types/page.tsx` (758 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Manage employment contract types, probation periods, and notice terms.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Duration, Notice Period, Contracts, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2)
- **Buttons & Actions:** Add Contract Type, Filters, setViewItem(ct)} >, openEdit(ct)} >, toggleStatusMutation.mutate(ct)} >, setDeleteTarget(ct)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description, Default Duration (months) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Delete Contract Type · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/contract-types`; `PUT /api/v1/hr/documents/contract-types/:param`; `POST /api/v1/hr/documents/contract-types`; `PATCH /api/v1/hr/documents/contract-types/:param/status`; `DELETE /api/v1/hr/documents/contract-types/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/contracts` — Employee Contracts
- **Source File:** `CMS/src/app/(workspace)/hr/documents/contracts/page.tsx` (1189 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Manage employee contracts and monitor expiry dates.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Contract Types, Add Contract, Filters, setPage(pNum)} >, = totalPages} onClick= > Next », setFormOpen(false)} > Cancel, setViewTarget(null)}> Close, setStatusTarget(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** End Date, Terms &amp; Conditions
- **Modals / Dialogs & Tabs:** **Modals:** Employee Contract Details, Update Contract Status, Delete Employee Contract · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/contracts`; `GET /api/v1/hr/documents/contract-types`; `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/documents/contracts/:param`; `POST /api/v1/hr/documents/contracts`; `PATCH /api/v1/hr/documents/contracts/:param/status`; `DELETE /api/v1/hr/documents/contracts/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/document-templates` — Document Templates
- **Source File:** `CMS/src/app/(workspace)/hr/documents/document-templates/page.tsx` (2 lines) · **Dependencies:** `app/(workspace)/hr/documents/templates/page.tsx`
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `../templates/page`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `../templates/page`
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Category, Placeholders, Format, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Filters, setPreviewItem(tpl)} >, openGenerateModal(tpl)} >, toggleStatusMutation.mutate(tpl)} >, setDeleteTarget(tpl)} >, = totalPages} onClick= > Next », setGenerateItem(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Delete Document Template · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/templates`; `GET /api/v1/hr/documents/categories`; `PATCH /api/v1/hr/documents/templates/:param/status`; `DELETE /api/v1/hr/documents/templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/employee` — Employee
- **Source File:** `CMS/src/app/(workspace)/hr/documents/employee/page.tsx` (21 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/documents/contracts`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/documents/contracts`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/documents/letters` — HR Letters Center
- **Source File:** `CMS/src/app/(workspace)/hr/documents/letters/page.tsx` (289 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Automated letter generation (Appointment, Experience, Relieving, Confirmation) with secure token merge.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Letter Title, Employee, Type, Issued Date, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(3)
- **Buttons & Actions:** setIsGenerateModalOpen(false)}>Cancel, setIsViewModalOpen(false)}>Close
- **Forms & Inputs:** Select Employee, Letter Type, Template (Optional), Letter Title (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Generate Official HR Letter · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/letters`; `GET /api/v1/hr/employees`; `GET /api/v1/hr/documents/templates`; `POST /api/v1/hr/documents/letters/generate`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/requests` — Requests
- **Source File:** `CMS/src/app/(workspace)/hr/documents/requests/page.tsx` (21 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/documents/letters`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/documents/letters`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/documents/templates` — Document Templates
- **Source File:** `CMS/src/app/(workspace)/hr/documents/templates/page.tsx` (765 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Reusable templates for generating HR documents.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Category, Placeholders, Format, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Filters, setPreviewItem(tpl)} >, openGenerateModal(tpl)} >, toggleStatusMutation.mutate(tpl)} >, setDeleteTarget(tpl)} >, = totalPages} onClick= > Next », setGenerateItem(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Delete Document Template · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/templates`; `GET /api/v1/hr/documents/categories`; `PATCH /api/v1/hr/documents/templates/:param/status`; `DELETE /api/v1/hr/documents/templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/templates/[id]` — View Document Template
- **Source File:** `CMS/src/app/(workspace)/hr/documents/templates/[id]/page.tsx` (197 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Preview the content and details of this document template.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/documents/templates/[id]/edit` — Edit Document Template
- **Source File:** `CMS/src/app/(workspace)/hr/documents/templates/[id]/edit/page.tsx` (298 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Update the content and settings of this document template.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(3), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** File Format, Description, Default Values
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/templates/:param`; `GET /api/v1/hr/documents/categories`; `PUT /api/v1/hr/documents/templates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/documents/templates/create` — Create Document Template
- **Source File:** `CMS/src/app/(workspace)/hr/documents/templates/create/page.tsx` (269 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Sub-route / Deep Link)
- **Purpose:** Build a new reusable document template.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(3), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description, Default Values
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/categories`; `POST /api/v1/hr/documents/templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/engagement` — Employee Engagement Suite
- **Source File:** `CMS/src/app/(workspace)/hr/engagement/page.tsx` (777 lines)
- **Navigation Group:** Communication & Content → Engagement Suite (Direct Sidebar Item)
- **Purpose:** Measure anonymous eNPS & pulse sentiment by department, run company polls, celebrate milestones, and manage peer kudos & rewards.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Department Sentiment Heatmap (k-Anonymity Enforced), Active &amp; Past Surveys, Recent Peer Kudos Recognitions, Upcoming Birthdays &amp; Work Anniversaries (30 Days), Reward Catalog, Employee Redemption Fulfillment Queue
- **Tables / Lists & Charts:** Data Table (Department, Responses, eNPS, Pulse Avg, Employee, Reward, Status, Action) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Department
- **Buttons & Actions:** setPollOpen(true)}> New Poll, setRewardOpen(true)}> Add Reward, setSurveyOpen(true)}> Launch Survey, Open Marketplace, refetch()}>Retry, setActiveTab(t.id)} >, setSurveyOpen(false)}>Cancel, setPollOpen(false)}>Cancel, setRewardOpen(false)}>Cancel
- **Forms & Inputs:** Survey Title, Type, Description, Poll Question, Options (one per line, minimum 2), Reward Name, Category, Points Cost, Stock Qty
- **Modals / Dialogs & Tabs:** **Modals:** Launch Anonymous eNPS / Pulse Survey, Launch Quick Company Poll, Add Reward Catalog Item · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/engagement/overview`; `POST /api/v1/hr/engagement/surveys`; `PATCH /api/v1/hr/engagement/surveys/:param/status`; `POST /api/v1/hr/engagement/polls`; `POST /api/v1/hr/engagement/rewards`; `POST /api/v1/hr/engagement/redemptions/:param/fulfill`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `engagement-suite` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/files` — Close details pane
- **Source File:** `CMS/src/app/(workspace)/hr/files/page.tsx` (9 lines) · **Dependencies:** `components/apps/file-manager/unified-file-manager.tsx`, `components/apps/file-manager/share-dialog.tsx`, `components/files/document-preview-modal.tsx`
- **Navigation Group:** Communication & Content → File Manager (Direct Sidebar Item)
- **Purpose:** HR Communication & Content screen (Close details pane) that lists/manages records, supports creation/editing forms, organizes 1 sub-tabs.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Type, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Download ZIP, Scan, setView("details")} title="Details View" >, setView("grid")} title="Grid View" >, setView("list")} title="List View" >, Create Folder, Save Changes, Move Here, Share, setZoom(100)} title="Reset Zoom" > (+2 more)
- **Forms & Inputs:** Folder Name, New Name, Destination Folder, Add people, teams, or departments, Public URL, Link Expiry (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** File Details · **Tabs:** Internal Collaborators
- **API Endpoints:** `GET /api/v1/v1/files/stats`; `GET /api/v1/v1/files`; `POST /api/v1/v1/files/folder`; `POST /api/v1/v1/files/:param/star`; `PATCH /api/v1/v1/files/:param/rename`; `PATCH /api/v1/v1/files/:param/move`; `POST /api/v1/v1/files/restore`; `POST /api/v1/v1/files/trash`; `POST /api/v1/v1/files/purge`; `GET /api/v1/v1/files/nodes/:param/download` `[CHECK/UNMATCHED]`; `GET /api/v1/v1/files/:param/acls`; `GET /api/v1/v1/files/principals/search?q`; `POST /api/v1/v1/files/:param/acls`; `DELETE /api/v1/v1/files/:param/acls/:param`; `POST /api/v1/v1/files/:param/public-link`; `DELETE /api/v1/v1/files/:param/public-link`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/media` — Media Library
- **Source File:** `CMS/src/app/(workspace)/hr/media/page.tsx` (21 lines)
- **Navigation Group:** Communication & Content → Media Library (Direct Sidebar Item)
- **Purpose:** Route alias/redirect to `/hr/files`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/files`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/meetings` — Meetings, Bookings & Conferencing
- **Source File:** `CMS/src/app/(workspace)/hr/meetings/page.tsx` (2950 lines)
- **Navigation Group:** Communication & Content → Meetings (Direct Sidebar Item)
- **Purpose:** Schedule internal HR meetings, publish external appointment booking pages, and manage 6-provider video conferencing.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Meetings on Selected Day, Active Booking Pages, Booked Appointments, Video Providers Ready
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Dropdowns(8), Date/Range
- **Buttons & Actions:** Rooms, Meeting Types, Schedule Meeting, New Booking Page, Create Booking Page, setDeleteBtTarget(bt)} >, setFormOpen(false)}> Cancel, setStatusTarget(null)}> Cancel, setDeleteTarget(null)} > Cancel, setBookingTypeModalOpen(false)} > Cancel (+2 more)
- **Forms & Inputs:** Description, Meeting Room, Recurrence End Date, Agenda, URL Slug, Host Email, IANA Timezone, Duration (min), Buffer Before, Buffer After (+4 more)
- **Modals / Dialogs & Tabs:** **Modals:** Update Meeting Status, Delete Meeting, Delete Booking Page, Cancel Booked Appointment · **Tabs:** Meetings Schedule ( ), Video Conferencing Hub (6 Providers)
- **API Endpoints:** `GET /api/v1/hr/meetings`; `GET /api/v1/hr/meetings/types`; `GET /api/v1/hr/meetings/rooms`; `GET /api/v1/hr/employees?limit`; `GET /api/v1/calendar/bookings/types`; `GET /api/v1/calendar/bookings/appointments`; `GET /api/v1/calendar/conferencing/providers`; `GET /api/v1/calendar/public/bookings/:param/:param/slots`; `PUT /api/v1/hr/meetings/:param`; `POST /api/v1/hr/meetings`; `PATCH /api/v1/hr/meetings/:param/status`; `DELETE /api/v1/hr/meetings/:param`; `PUT /api/v1/calendar/bookings/types/:param`; `POST /api/v1/calendar/bookings/types`; `DELETE /api/v1/calendar/bookings/types/:param`; `POST /api/v1/calendar/bookings/appointments/:param/cancel`; `PUT /api/v1/calendar/conferencing/providers/:param`; `POST /api/v1/calendar/conferencing/rooms`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/meetings/[id]` — No attendees added yet.
- **Source File:** `CMS/src/app/(workspace)/hr/meetings/[id]/page.tsx` (1237 lines)
- **Navigation Group:** Communication & Content → Meetings (Sub-route / Deep Link)
- **Purpose:** View meeting details
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(9), Date/Range
- **Buttons & Actions:** Add Attendee, Add Minute, setAttModalOpen(false)}> Cancel, setMinModalOpen(false)}> Cancel
- **Forms & Inputs:** RSVP Status, Attendance Status, Decline Reason, Recorded Date, Recorded Time
- **Modals / Dialogs & Tabs:** **Modals:** Attendee Details, Meeting Minute Details · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/meetings/:param`; `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/meetings/:param/attendees/:param`; `POST /api/v1/hr/meetings/:param/attendees`; `DELETE /api/v1/hr/meetings/:param/attendees/:param`; `PUT /api/v1/hr/meetings/:param/minutes/:param`; `POST /api/v1/hr/meetings/:param/minutes`; `DELETE /api/v1/hr/meetings/:param/minutes/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/meetings/action-items` — Action Items
- **Source File:** `CMS/src/app/(workspace)/hr/meetings/action-items/page.tsx` (1131 lines)
- **Navigation Group:** Communication & Content → Meetings (Direct Sidebar Item)
- **Purpose:** Manage tasks and follow-ups assigned from meetings.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7), Date/Range
- **Buttons & Actions:** Add Action Item, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setProgressTarget(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description, Progress Notes
- **Modals / Dialogs & Tabs:** **Modals:** Action Item Details, Update Progress, Delete Action Item · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/meetings/action-items`; `GET /api/v1/hr/meetings`; `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/meetings/action-items/:param`; `POST /api/v1/hr/meetings/action-items`; `DELETE /api/v1/hr/meetings/action-items/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/meetings/rooms` — Meeting Rooms
- **Source File:** `CMS/src/app/(workspace)/hr/meetings/rooms/page.tsx` (980 lines)
- **Navigation Group:** Communication & Content → Meetings (Direct Sidebar Item)
- **Purpose:** Manage rooms and spaces available for meetings.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4)
- **Buttons & Actions:** Add Meeting Room, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description, Location, Equipment
- **Modals / Dialogs & Tabs:** **Modals:** Delete Meeting Room · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/meetings/rooms`; `PUT /api/v1/hr/meetings/rooms/:param`; `POST /api/v1/hr/meetings/rooms`; `PATCH /api/v1/hr/meetings/rooms/:param/status`; `DELETE /api/v1/hr/meetings/rooms/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/meetings/types` — Meeting Types
- **Source File:** `CMS/src/app/(workspace)/hr/meetings/types/page.tsx` (515 lines)
- **Navigation Group:** Communication & Content → Meetings (Direct Sidebar Item)
- **Purpose:** Define categories for organizing meetings.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Meeting Type · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/meetings/types`; `PUT /api/v1/hr/meetings/types/:param`; `POST /api/v1/hr/meetings/types`; `PATCH /api/v1/hr/meetings/types/:param/status`; `DELETE /api/v1/hr/meetings/types/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/profile` — Profile Settings
- **Source File:** `CMS/src/app/(workspace)/hr/profile/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/profile/page.tsx`, `components/profile/linked-accounts-card.tsx`
- **Navigation Group:** Communication & Content → My Profile (Direct Sidebar Item)
- **Purpose:** Manage your personal information, password security, and two-factor authentication.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Save Changes, refetch()}> Retry
- **Forms & Inputs:** Avatar, Mobile Number, URL Slug, Confirm Password, Account Password, Or 6-Digit 2FA Code (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/auth/me`; `GET /api/v1/auth/2fa/status`; `PUT /api/v1/auth/profile`; `POST /api/v1/auth/profile/avatar`; `DELETE /api/v1/auth/profile/avatar`; `POST /api/v1/auth/change-password/request-otp`; `POST /api/v1/auth/change-password`; `POST /api/v1/auth/2fa/totp/initiate`; `POST /api/v1/auth/2fa/totp/confirm`; `POST /api/v1/auth/2fa/disable`; `GET /api/v1/auth/oauth/linked`; `POST /api/v1/auth/oauth/link/:param/start`; `DELETE /api/v1/auth/oauth/linked/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/reports/custom` — Custom Reports
- **Source File:** `CMS/src/app/(workspace)/hr/reports/custom/page.tsx` (8 lines)
- **Navigation Group:** Communication & Content → Custom Reports (Direct Sidebar Item)
- **Purpose:** HR Communication & Content screen (Custom Reports) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

### Section: Finance & Assets (28 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 40 | `/hr/assets` | Assets | Asset Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 9 | Spinner/Loading / Inline empty check / Toast error |
| 41 | `/hr/assets/[id]` | Asset Details | Asset Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 6 | Spinner/Loading / Inline empty check / Toast error |
| 42 | `/hr/assets/depreciation` | Asset Depreciation Report | Asset Management | 6. Desktop-only Configuration | HR/Admin RBAC | 2 | Spinner/Loading / Inline empty check / Toast error |
| 43 | `/hr/assets/depreciations` | Depreciations | Asset Management | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 44 | `/hr/assets/requests-maintenance` | Asset Requests & Maintenance | Asset Management | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 45 | `/hr/assets/types` | Asset Types | Asset Management | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 46 | `/hr/benefits` | Benefits Administration (GMC / GPA / GTL, NPS & ESOP) | Benefits, NPS & ESOP | 8. Add-on Restricted | addon:`benefits-admin` | 4 | Spinner/Loading / Inline empty check / Toast error |
| 47 | `/hr/compliance/clra` | Contract Labour (CLRA) & Principal Employer Compliance | Contract Labour (CLRA) | 6. Desktop-only Configuration | addon:`clra-management` | 3 | Spinner/Loading / Inline empty check / Toast error |
| 48 | `/hr/compliance/posh-calendar` | POSH / ICC Governance & India Statutory Compliance Calendar | POSH & Statutory Calendar | 8. Add-on Restricted | addon:`posh-compliance` | 5 | Spinner/Loading / Inline empty check / Toast error |
| 49 | `/hr/payroll` | Lock Attendance & Leave Inputs | Payroll Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Skeleton / Inline empty check / Minimal |
| 50 | `/hr/payroll/billing` | Client Billing &amp; Tax Invoices | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / None / Toast error |
| 51 | `/hr/payroll/command-hub` | Monthly Payroll Command Hub | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 10 | Spinner/Loading / Inline empty check / Minimal |
| 52 | `/hr/payroll/compensation` | Enterprise Compensation & Increment Planning | Payroll Management | 8. Add-on Restricted | addon:`compensation-planning` | 9 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 53 | `/hr/payroll/components` | Salary Components | Payroll Management | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 54 | `/hr/payroll/dashboard` | Payroll Dashboard | Payroll Management | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 55 | `/hr/payroll/employee-salaries` | Employee Salaries | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 56 | `/hr/payroll/ewa` | Earned Wage Access (EWA) Administration | Earned Wage Access (EWA) | 8. Add-on Restricted | addon:`earned-wage-access` | 3 | Spinner/Loading / Inline empty check / Toast error |
| 57 | `/hr/payroll/forms` | Statutory Forms, Returns & Labour Codes Compliance | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 58 | `/hr/payroll/payslips` | Payslips | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / Inline empty check / Toast error |
| 59 | `/hr/payroll/reimbursements-loans` | Reimbursements &amp; Loans | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 9 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 60 | `/hr/payroll/runs` | Payroll Runs | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 61 | `/hr/payroll/runs/[id]` | [Id] | Payroll Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 62 | `/hr/payroll/salaries` | Employee Salaries | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 63 | `/hr/payroll/settings` | India Statutory & Payroll Configuration Center | Payroll Management | 6. Desktop-only Configuration | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 64 | `/hr/payroll/setup` | Payroll & Statutory Setup | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | None/Static / None / Toast error |
| 65 | `/hr/payroll/statutory-registers` | Statutory Registers | Payroll Management | 6. Desktop-only Configuration | HR/Admin RBAC | 1 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 66 | `/hr/payroll/structures` | Salary Structure Template Builder | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Inline empty check / Toast error |
| 67 | `/hr/payroll/tax` | Tax Declarations &amp; TDS | Payroll Management | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |

#### `/hr/assets` — Assets
- **Source File:** `CMS/src/app/(workspace)/hr/assets/page.tsx` (1711 lines)
- **Navigation Group:** Finance & Assets → Asset Management (Direct Sidebar Item)
- **Purpose:** Track and manage company assets and their assignments.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Assigned To, Asset Code, Status, Location, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(10), Date/Range
- **Buttons & Actions:** Dashboard, Depreciation Report, Add Asset, Filters, Reset, = totalPages} onClick= > Next, setIsAssetModalOpen(false)} > Cancel, setAssignTarget(null)}> Cancel, setReturnTarget(null)}> Cancel, setMaintTarget(null)}> Cancel (+1 more)
- **Forms & Inputs:** Description, Supplier, Warranty Information, Warranty Expiry Date, Images, Documents, Depreciation Method, Useful Life (Years), Salvage Value (INR), Notes (+2 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Assign Asset, Return Asset, Schedule Maintenance, Delete Asset · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/v1/me/assets`; `GET /api/v1/hr/assets`; `PUT /api/v1/hr/assets/:param`; `POST /api/v1/hr/assets`; `POST /api/v1/hr/assets/:param/assign`; `POST /api/v1/hr/assets/:param/return`; `POST /api/v1/hr/assets/:param/maintenance`; `DELETE /api/v1/hr/assets/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/assets/[id]` — Asset Details
- **Source File:** `CMS/src/app/(workspace)/hr/assets/[id]/page.tsx` (1017 lines)
- **Navigation Group:** Finance & Assets → Asset Management (Sub-route / Deep Link)
- **Purpose:** Full specs, current assignment, maintenance logs, and financial depreciation.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(4), Date/Range
- **Buttons & Actions:** Back to Assets, Back, setIsAssignOpen(false)}> Cancel, setIsReturnOpen(false)}> Cancel, setIsMaintOpen(false)}> Cancel
- **Forms & Inputs:** Notes, Start Date, End Date, Cost (INR), Supplier, Details (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Assign Asset, Return Asset, Schedule Maintenance · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/assets/:param`; `GET /api/v1/employees`; `POST /api/v1/hr/assets/:param/assign`; `POST /api/v1/hr/assets/:param/return`; `POST /api/v1/hr/assets/:param/maintenance`; `PATCH /api/v1/hr/assets/maintenance/:param/complete`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/assets/depreciation` — Asset Depreciation Report
- **Source File:** `CMS/src/app/(workspace)/hr/assets/depreciation/page.tsx` (507 lines)
- **Navigation Group:** Finance & Assets → Asset Management (Direct Sidebar Item)
- **Purpose:** View depreciation schedules and current value of assets.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Depreciation Method) · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** Asset List, Dashboard, Export CSV, Filters, Reset
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/assets/types`; `GET /api/v1/hr/assets/depreciation/report`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/hr/assets/depreciations` — Depreciations
- **Source File:** `CMS/src/app/(workspace)/hr/assets/depreciations/page.tsx` (21 lines)
- **Navigation Group:** Finance & Assets → Asset Management (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/assets/depreciation`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/assets/depreciation`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/assets/requests-maintenance` — Asset Requests & Maintenance
- **Source File:** `CMS/src/app/(workspace)/hr/assets/requests-maintenance/page.tsx` (237 lines)
- **Navigation Group:** Finance & Assets → Asset Management (Sub-route / Deep Link)
- **Purpose:** Review hardware requisitions from staff, and oversee device repair / servicing logs.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Requested Item, Purpose, Priority, Status, Actions, Asset, Service Type (+2 more)) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** Staff Requisitions ( ), Maintenance & Repairs ( )
- **API Endpoints:** `GET /api/v1/hr/assets/requests-maintenance`; `PATCH /api/v1/hr/assets/requests/:param`; `PATCH /api/v1/hr/assets/maintenance/:param/complete`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/assets/types` — Asset Types
- **Source File:** `CMS/src/app/(workspace)/hr/assets/types/page.tsx` (417 lines)
- **Navigation Group:** Finance & Assets → Asset Management (Direct Sidebar Item)
- **Purpose:** Categorize assets by type for better organization.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Assets, Actions) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Cancel, Search, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Asset Type · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/assets/types`; `POST /api/v1/hr/assets/types`; `PATCH /api/v1/hr/assets/types/:param`; `DELETE /api/v1/hr/assets/types/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/benefits` — Benefits Administration (GMC / GPA / GTL, NPS & ESOP)
- **Source File:** `CMS/src/app/(workspace)/hr/benefits/page.tsx` (476 lines)
- **Navigation Group:** Finance & Assets → Benefits, NPS & ESOP (Direct Sidebar Item)
- **Purpose:** Configure corporate insurance plans, monitor employee dependent enrollments & monthly top-up deductions, settle claims, and manage ESOP vesting.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Plan &amp; e-Card, Total Cover, Monthly Payroll Deduction, Claim / Employee, Hospital, Amount, Status (+2 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range
- **Buttons & Actions:** setEsopOpen(true)}> Issue ESOP Grant, setPlanOpen(true)}> New Benefit Plan, Open Marketplace, refetch()}>Retry, setActiveTab(t.id)}>, setPlanOpen(false)}>Cancel, Create Plan, setEsopOpen(false)}>Cancel, Issue Grant
- **Forms & Inputs:** Plan Name, Plan Type, Insurer / Provider, Base Cover, Employer / yr, Top-Up Rate %, Master Policy Number (Optional), Employee, Grant Date, Total Options (+2 more)
- **Modals / Dialogs & Tabs:** **Modals:** Create Corporate Benefit Plan, Issue Employee ESOP Grant · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/benefits/overview`; `POST /api/v1/hr/benefits/plans`; `POST /api/v1/hr/benefits/esop-grants`; `POST /api/v1/hr/benefits/claims/:param/review`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `benefits-admin` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/compliance/clra` — Contract Labour (CLRA) & Principal Employer Compliance
- **Source File:** `CMS/src/app/(workspace)/hr/compliance/clra/page.tsx` (386 lines)
- **Navigation Group:** Finance & Assets → Contract Labour (CLRA) (Direct Sidebar Item)
- **Purpose:** Manage contractor agency licenses & worker caps, issue plant gate passes, audit daily wages against state statutory minimums, and maintain Form XIII registers.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Contractor Agencies (CLRA Form XII / License Master)
- **Tables / Lists & Charts:** Data Table (Worker &amp; Agency, Gate Pass, Skill / State, Daily Wage vs Min, Audit Verdict) · **Charts:** None
- **Filters & Search:** Dropdowns(4)
- **Buttons & Actions:** Open Marketplace, refetch()}>Retry, setAgencyOpen(false)}>Cancel, Register Agency, setWorkerOpen(false)}>Cancel, Enroll &amp; Issue Gate Pass
- **Forms & Inputs:** Agency Name, Contact Person, Phone, CLRA License Number, Max Licensed Workers, Principal Employer Establishment, Contractor Agency, Worker Full Name, Skill Category, Work State (+2 more)
- **Modals / Dialogs & Tabs:** **Modals:** Register CLRA Contractor Agency, Enroll Contract Worker &amp; Issue Gate Pass · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/clra/overview`; `POST /api/v1/hr/clra/agencies`; `POST /api/v1/hr/clra/workers`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `clra-management` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/compliance/posh-calendar` — POSH / ICC Governance & India Statutory Compliance Calendar
- **Source File:** `CMS/src/app/(workspace)/hr/compliance/posh-calendar/page.tsx` (397 lines)
- **Navigation Group:** Finance & Assets → POSH & Statutory Calendar (Direct Sidebar Item)
- **Purpose:** Track PF, ESIC, TDS u/s 392, PT, and Form 138 due dates alongside POSH Act 2013 ICC quorum, 90-day inquiry SLAs, and Section 21 annual disclosures.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Statutory Returns &amp; Challan Calendar
- **Tables / Lists & Charts:** Data Table (Filing, Period, Due Date, Status, Action) · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** setIccOpen(true)}> Appoint ICC Member, Open Marketplace, refetch()}>Retry, setActiveTab(t.id)}>, markFiledMut.mutate(t.id)}>Mark Filed, updateCaseMut.mutate( )}>Start Inquiry, updateCaseMut.mutate( )}>Close Case, setIccOpen(false)}>Cancel, Appoint Member
- **Forms & Inputs:** ICC Role, Pick Existing Employee (Optional), Member Full Name, Email Address
- **Modals / Dialogs & Tabs:** **Modals:** Appoint POSH ICC Committee Member · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/posh-compliance/overview`; `POST /api/v1/hr/posh-compliance/calendar/generate-month`; `POST /api/v1/hr/posh-compliance/calendar/:param/mark-filed`; `POST /api/v1/hr/posh-compliance/icc-members`; `PATCH /api/v1/hr/posh-compliance/cases/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `posh-compliance` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll` — Lock Attendance & Leave Inputs
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/page.tsx` (419 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Execute monthly & off-cycle pay runs, manage approval gates, distribute payslips, and audit statutory filings.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Pay Period, Employees, Gross, Net Pay, Status, Workspace) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Payslips, New Pay Run, Launch Payroll Run, Open
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/payroll/runs`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/payroll/billing` — Client Billing &amp; Tax Invoices
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/billing/page.tsx` (357 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Reconcile Billable CTC, EPF/EDLI/Admin charges, MMU Service Charges, and generate HSN 998517 GST Tax Invoices in INR.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Select Payroll Run, Service Charge / MMU (%), Invoice Number, Invoice Date, Due Date, Client Name (Bill To / Ship To), Client GSTIN, Client Billing Address, Supplier GSTIN, Place of Supply (+1 more)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/payroll/runs`; `GET /api/v1/hr/payroll/runs/:param/billing-summary`; `POST /api/v1/hr/payroll/runs/:param/tax-invoice/pdf`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast

#### `/hr/payroll/command-hub` — Monthly Payroll Command Hub
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/command-hub/page.tsx` (791 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** End-to-end 16-stage automated lifecycle, dual approval gates, and failure-resilient orchestration
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Lifecycle Action Gates
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** setShowRejectModal(false)}> Cancel, rejectMutation.mutate()} >
- **Forms & Inputs:** Mandatory Rejection Reason:
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/payroll/cycles`; `GET /api/payroll/cycles/:param`; `GET /api/payroll/cycles/:param/variance`; `POST /api/payroll/cycles`; `POST /api/payroll/cycles/:param/lock-attendance`; `POST /api/payroll/cycles/:param/calculate`; `PATCH /api/payroll/cycles/:param/submit-review`; `PATCH /api/payroll/cycles/:param/approve`; `PATCH /api/payroll/cycles/:param/reject`; `POST /api/payroll/cycles/:param/finalize`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Query Refresh

#### `/hr/payroll/compensation` — Enterprise Compensation & Increment Planning
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/compensation/page.tsx` (675 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Multi-layer department budgets, Rating × Compa-Ratio merit matrix, guardrails, and automatic payroll arrears.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Merit &amp; Increment Worksheet, Automatic Retroactive Payroll Arrears Ledger
- **Tables / Lists & Charts:** Data Table (Employee, Rating / CR, Current CTC, Merit Band, Proposed %, Revised CTC, Guardrails / Status, Action (+2 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range
- **Buttons & Actions:** Open App Marketplace, refetchCycles()}>Retry, initMutation.mutate(activeCycle.id)}>, refetchWorkbench()}>Retry, setCreateOpen(true)}>Create Comp Cycle, refetchArrears()}>Retry, setCreateOpen(false)}>Cancel, setEditingProp(null)}>Cancel
- **Forms & Inputs:** Cycle Name, Effective Date, Org Merit Budget % (0–100), Financial Year, Link Appraisal Cycle (Optional), Proposed Hike %, Lump-Sum Bonus
- **Modals / Dialogs & Tabs:** **Modals:** Create Compensation &amp; Increment Cycle, Adjust Increment Proposal · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/compensation/cycles`; `GET /api/v1/hr/compensation/cycles/:param/workbench`; `GET /api/v1/hr/compensation/arrears`; `POST /api/v1/hr/compensation/cycles`; `POST /api/v1/hr/compensation/cycles/:param/initialize`; `PUT /api/v1/hr/compensation/proposals/:param`; `POST /api/v1/hr/compensation/cycles/:param/approve-all`; `POST /api/v1/hr/compensation/cycles/:param/apply`; `POST /api/v1/hr/compensation/arrears/:param/mark-paid`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `compensation-planning` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/components` — Salary Components
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/components/page.tsx` (650 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Define earnings and deductions that drive employee salary assignments and dynamic payroll sheets.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Component, Type, Amount / Basis, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6), Status
- **Buttons & Actions:** Cancel, Search, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Code, Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Salary Component · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/payroll/components`; `POST /api/v1/hr/payroll/components`; `PUT /api/v1/hr/payroll/components/:param`; `PATCH /api/v1/hr/payroll/components/:param`; `DELETE /api/v1/hr/payroll/components/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/dashboard` — Payroll Dashboard
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/dashboard/page.tsx` (8 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** HR Finance & Assets screen (Payroll Dashboard) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/payroll/employee-salaries` — Employee Salaries
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/employee-salaries/page.tsx` (1007 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Manage salary structures and components for employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Basic Salary, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Add Employee Salary, Filters, Reset, = totalPages} onClick= > Next, setIsFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Effective Date, Salary Components (Optional), Notes / Remarks
- **Modals / Dialogs & Tabs:** **Modals:** Delete Employee Salary · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/hr/payroll/components`; `GET /api/v1/hr/payroll/employee-salaries`; `PUT /api/v1/hr/payroll/employee-salaries/:param`; `POST /api/v1/hr/payroll/employee-salaries`; `PATCH /api/v1/hr/payroll/employee-salaries/:param`; `DELETE /api/v1/hr/payroll/employee-salaries/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/ewa` — Earned Wage Access (EWA) Administration
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/ewa/page.tsx` (236 lines)
- **Navigation Group:** Finance & Assets → Earned Wage Access (EWA) (Direct Sidebar Item)
- **Purpose:** Configure zero-interest accrued salary drawdown caps, partner IMPS adapters (Refyne/SalarySe/Sandbox), and track automatic monthly payroll recovery.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** EWA Policy Guardrails, EWA Drawdowns &amp; Payroll Recovery Ledger
- **Tables / Lists & Charts:** Data Table (Employee, Requested / Net, Status / UTR, Action) · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** Open Marketplace, refetch()}>Retry, Save Policy, actionMut.mutate( )}>Disburse, actionMut.mutate( )}>Reject, actionMut.mutate( )}>Mark Recovered
- **Forms & Inputs:** Max Drawdown % of Accrued Salary (10–80%), Flat Convenience Fee, Minimum Days Worked (1–31), Payout Partner Adapter
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/ewa/overview`; `PUT /api/v1/hr/ewa/policy`; `POST /api/v1/hr/ewa/requests/:param/action`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `earned-wage-access` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/forms` — Statutory Forms, Returns & Labour Codes Compliance
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/forms/page.tsx` (534 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Income-tax Act 2025 (Form 130 / Form 138), Legacy FY 2025-26 (Form 16 / 24Q), EPF/ESIC/PT returns, and Four Labour Codes 50% Wage Rule & Fixed-Term Gratuity audit.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** }> Retry
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/payroll/forms/summary?year&month`; `GET /api/v1/compliance/labour-codes/wage-audit`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/payroll/payslips` — Payslips
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/payslips/page.tsx` (929 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Browse and download employee payslips.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Net Pay, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** = totalPages} onClick= > Next, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Delete Payslip · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `DELETE /api/v1/hr/payroll/payslips/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/reimbursements-loans` — Reimbursements &amp; Loans
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/reimbursements-loans/page.tsx` (655 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Manage employee salary advances, EMI deductions, and payroll reimbursements synced to Payroll Runs.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Type, Principal, Monthly EMI, Outstanding, Status, Actions, Claim Title (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range
- **Buttons & Actions:** setLoanModalOpen(false)}> Cancel, setClaimModalOpen(false)}> Cancel
- **Forms & Inputs:** Employee, Loan Type, Principal (INR), Interest (%), Tenure (Mos), Start Month, Reason, Claim Title, Amount (INR), Expense Date (+1 more)
- **Modals / Dialogs & Tabs:** **Modals:** Issue Employee Loan / Advance, Add Payroll Reimbursement · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/hr/payroll/loans`; `GET /api/v1/hr/payroll/reimbursements`; `POST /api/v1/hr/payroll/loans`; `PATCH /api/v1/hr/payroll/loans/:param`; `DELETE /api/v1/hr/payroll/loans/:param`; `POST /api/v1/hr/payroll/reimbursements`; `PATCH /api/v1/hr/payroll/reimbursements/:param`; `DELETE /api/v1/hr/payroll/reimbursements/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/runs` — Payroll Runs
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/runs/page.tsx` (725 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Process and manage payroll runs for each pay period.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Frequency, Pay Period, Employees, Gross Pay, Net Pay, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range
- **Buttons & Actions:** Add Payroll Run, shiftMonth(1)} aria-label="Next month" >, = totalPages} onClick= > Next, setIsModalOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Notes
- **Modals / Dialogs & Tabs:** **Modals:** Delete Payroll Run · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/payroll/runs`; `PUT /api/v1/hr/payroll/runs/:param`; `POST /api/v1/hr/payroll/runs`; `POST /api/v1/hr/payroll/runs/:param/generate-payslips`; `DELETE /api/v1/hr/payroll/runs/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/runs/[id]` — [Id]
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/runs/[id]/page.tsx` (853 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Dynamic salary sheet driven by configured Salary Components, attendance/LOP, and statutory deductions.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Days (P/W), LOP, Basic, Gross Pay, Total Ded., Net Pay, Details (+2 more)) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Back to Payroll Runs, Back, setViewMode("sheet")} > Component Sheet, setViewMode("summary")} > Summary View, setTwoFaOpen(false)}>Cancel, submitTwoFaMutation.mutate()} >, setChangesOpen(false)}>Cancel
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `POST /api/v1/figma-suite/payroll/runs/:param/submit-2fa`; `POST /api/v1/figma-suite/payroll/runs/:param/request-changes`; `POST /api/v1/figma-suite/payroll/runs/:param/exclude-offcycle`; `GET /api/v1/hr/payroll/runs/:param`; `GET /api/v1/hr/payroll/runs/:param/checklist`; `POST /api/v1/hr/payroll/runs/:param/sync-agent`; `POST /api/v1/hr/payroll/runs/:param/generate-payslips`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/salaries` — Employee Salaries
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/salaries/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/payroll/employee-salaries/page.tsx`
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Manage salary structures and components for employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Basic Salary, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Add Employee Salary, Filters, Reset, = totalPages} onClick= > Next, setIsFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Effective Date, Salary Components (Optional), Notes / Remarks
- **Modals / Dialogs & Tabs:** **Modals:** Delete Employee Salary · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/hr/payroll/components`; `GET /api/v1/hr/payroll/employee-salaries`; `PUT /api/v1/hr/payroll/employee-salaries/:param`; `POST /api/v1/hr/payroll/employee-salaries`; `PATCH /api/v1/hr/payroll/employee-salaries/:param`; `DELETE /api/v1/hr/payroll/employee-salaries/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/settings` — India Statutory & Payroll Configuration Center
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/settings/page.tsx` (1205 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Comprehensive All-India 36 Jurisdictions (28 States & 8 UTs) statutory rule registry, official gazette ingestion, employer policies, and real-time calculation simulation.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Canonical Jurisdictions, Active Statutory Modules, Official Government Portals, Database Persistence
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7), Date/Range
- **Buttons & Actions:** setSelectedTypeFilter("ALL")} > All, setSelectedCategoryFilter(cat)} >, setIsIngestModalOpen(false)}> Cancel, setInspectedRule(null)}> Close
- **Forms & Inputs:** Pay Cycle Frequency, Cutoff Start Day, Cutoff End Day, Primary Establishment State, Corporate Salary Disbursement Format, Monthly Earned Gross (₹), Basic Salary (₹), Work Location Jurisdiction, Tax Regime, Statutory Module (+4 more)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** Statutory Registry, Employer Policies, Official Ingestion, Payroll Simulator
- **API Endpoints:** `GET /api/hr/payroll/settings`; `GET /api/hr/payroll/jurisdictions`; `GET /api/hr/payroll/jurisdictions/:param/rules`; `GET /api/hr/payroll/amendments/sources`; `POST /api/hr/payroll/settings`; `POST /api/hr/payroll/amendments/ingest`; `POST /api/hr/payroll/simulate`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/setup` — Payroll & Statutory Setup
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/setup/page.tsx` (300 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Consolidated configuration for statutory policy packs, state professional tax rules, pay cycles, and disbursement banking.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Professional Tax (PT) State Slabs, Pay Cycle & Cutoff Windows, Corporate Bank Disbursement Formats
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Statutory Wage Ceiling (₹/month), Employee Contribution Rate (%), Gross Wage Ceiling (₹/month), Employee Rate (%), Employer Rate (%), Cutoff Start Day, Standard Working Days per Month, Corporate Bank Format
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** Statutory Policy Packs, Pay Cycle & Cutoffs, Bank Payout Formats
- **API Endpoints:** `GET /api/hr/payroll/settings`; `POST /api/hr/payroll/settings`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/statutory-registers` — Statutory Registers
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/statutory-registers/page.tsx` (300 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Live statutory wage, attendance, and employee compliance registers generated from Payroll Runs.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Department, PAN / UAN, Present / LOP, Gross Wages, Deductions, Net Wages (+1 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** Export CSV
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/payroll/statutory-registers/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/payroll/structures` — Salary Structure Template Builder
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/structures/page.tsx` (679 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Design and manage versioned compensation structures with dynamic percentage and fixed formulas.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Active Structures, Available Components, Default Structure, Statutory Policy, Configured Salary Structure Templates
- **Tables / Lists & Charts:** Data Table (Template Name, Description, Base Days, Frequency, Components, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** New Structure Template, setBuilderModalOpen(false)}> Cancel
- **Forms & Inputs:** Structure Name, Description, Base Calculation Days, Component Allocation, Add from Component Library:, Sample Monthly CTC (₹), Assessment State
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/payroll/salary-structures`; `GET /api/payroll/salary-components`; `POST /api/payroll/salary-structures/preview`; `PUT /api/payroll/salary-structures/:param`; `POST /api/payroll/salary-structures`; `DELETE /api/payroll/salary-structures/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/payroll/tax` — Tax Declarations &amp; TDS
- **Source File:** `CMS/src/app/(workspace)/hr/payroll/tax/page.tsx` (406 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Sub-route / Deep Link)
- **Purpose:** Verify Section 80C, 80D, HRA exemptions, and Old vs New Tax Regime preferences before Payroll Runs.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Financial Year, Tax Regime, Declared, Approved, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** setModalOpen(false)}> Cancel
- **Forms & Inputs:** Employee, Tax Regime, Section 80C (INR), Section 80D (INR), HRA Exemption (INR), Other Exemptions (INR)
- **Modals / Dialogs & Tabs:** **Modals:** Add Employee Tax Declaration · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/hr/payroll/tax/declarations`; `POST /api/v1/hr/payroll/tax/declarations`; `PATCH /api/v1/hr/payroll/tax/declarations/:param`; `DELETE /api/v1/hr/payroll/tax/declarations/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: HR Operations (5 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 68 | `/hr` | Hr | Root | 2. Mobile Simplified Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 69 | `/hr/awards` | Awards | awards | 2. Mobile Simplified Screen | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 70 | `/hr/todo` | Workplace Tasks & Action Items | todo | 2. Mobile Simplified Screen | HR/Admin RBAC | 12 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 71 | `/hr/todo/gantt` | HR Gantt Timeline | todo | 5. Nested Tab or Subview | HR/Admin RBAC | 12 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 72 | `/hr/zoom-meetings` | Zoom Meetings | zoom-meetings | 8. Add-on Restricted | addon:`zoom-meetings` | 6 | Spinner/Loading / Inline empty check / Toast error |

#### `/hr` — Hr
- **Source File:** `CMS/src/app/(workspace)/hr/page.tsx` (8 lines)
- **Navigation Group:** HR Operations → Root (Sub-route / Deep Link)
- **Purpose:** HR HR Operations screen (Hr) that renders workspace view.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/awards` — Awards
- **Source File:** `CMS/src/app/(workspace)/hr/awards/page.tsx` (747 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** HR Operations → awards (Sub-route / Deep Link)
- **Purpose:** Manage awards and recognitions given to employees.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Award Type, Gift, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Add Award, Clear, Filters, setViewItem(award)} >, handleOpenEdit(award)} >, setDeleteTarget(award)} >, setIsFormOpen(false)}> Cancel
- **Forms & Inputs:** Gift (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/hr/awards?limit`; `GET /api/hr/organization/award-types?limit` `[CHECK/UNMATCHED]`; `GET /api/employees?limit`; `POST /api/hr/awards`; `PUT /api/hr/awards/:param`; `DELETE /api/hr/awards/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/todo` — Workplace Tasks & Action Items
- **Source File:** `CMS/src/app/(workspace)/hr/todo/page.tsx` (9 lines) · **Dependencies:** `components/todo/unified-todo-app.tsx`
- **Navigation Group:** HR Operations → todo (Sub-route / Deep Link)
- **Purpose:** Authorized workspace tasks
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Total Deliverables, Pending Actions, Completed, High Priority / Urgent
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Clear all ( ), Retry, Add, setEditingCatId(null)} > Cancel, onOpenChange(false)}> Close, handleOpenEdit(selectedTodo)} >, setSelectedTodo(null)} >, handleDeleteSubtask(item.id)} >, setSelectedTodo(null)} > Close Panel, setGanttWindowOffset(0)} > Today
- **Forms & Inputs:** New Category, Available Categories, Task Title, Description, Priority, Category Tag, Assignees, Start Date (Gantt), Due Date (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Task Details · **Tabs:** None
- **API Endpoints:** `POST /api/v1/todos/categories`; `PUT /api/v1/todos/categories/:param`; `DELETE /api/v1/todos/categories/:param`; `GET /api/v1/todos?includeAssigned`; `GET /api/v1/todos/assignees`; `GET /api/v1/todos/categories`; `POST /api/v1/todos`; `PUT /api/v1/todos/:param`; `DELETE /api/v1/todos/:param`; `PATCH /api/v1/todos/:param/checklist/:param`; `DELETE /api/v1/todos/:param/checklist/:param`; `POST /api/v1/todos/:param/comments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/todo/gantt` — HR Gantt Timeline
- **Source File:** `CMS/src/app/(workspace)/hr/todo/gantt/page.tsx` (8 lines) · **Dependencies:** `components/todo/unified-todo-app.tsx`
- **Navigation Group:** HR Operations → todo (Sub-route / Deep Link)
- **Purpose:** Authorized workspace tasks
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Total Deliverables, Pending Actions, Completed, High Priority / Urgent
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Clear all ( ), Retry, Add, setEditingCatId(null)} > Cancel, onOpenChange(false)}> Close, handleOpenEdit(selectedTodo)} >, setSelectedTodo(null)} >, handleDeleteSubtask(item.id)} >, setSelectedTodo(null)} > Close Panel, setGanttWindowOffset(0)} > Today
- **Forms & Inputs:** New Category, Available Categories, Task Title, Description, Priority, Category Tag, Assignees, Start Date (Gantt), Due Date (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Task Details · **Tabs:** None
- **API Endpoints:** `POST /api/v1/todos/categories`; `PUT /api/v1/todos/categories/:param`; `DELETE /api/v1/todos/categories/:param`; `GET /api/v1/todos?includeAssigned`; `GET /api/v1/todos/assignees`; `GET /api/v1/todos/categories`; `POST /api/v1/todos`; `PUT /api/v1/todos/:param`; `DELETE /api/v1/todos/:param`; `PATCH /api/v1/todos/:param/checklist/:param`; `DELETE /api/v1/todos/:param/checklist/:param`; `POST /api/v1/todos/:param/comments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/zoom-meetings` — Zoom Meetings
- **Source File:** `CMS/src/app/(workspace)/hr/zoom-meetings/page.tsx` (1101 lines)
- **Navigation Group:** HR Operations → zoom-meetings (Sub-route / Deep Link)
- **Purpose:** Schedule, manage, and start video meetings seamlessly with Zoom.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Date/Range
- **Buttons & Actions:** setFormOpen(false)} > Cancel, setViewTarget(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Passcode, Invite Employees, Description / Agenda
- **Modals / Dialogs & Tabs:** **Modals:** Delete Zoom Meeting · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/zoom-meetings`; `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/zoom-meetings/:param`; `POST /api/v1/hr/zoom-meetings`; `PATCH /api/v1/hr/zoom-meetings/:param/status`; `DELETE /api/v1/hr/zoom-meetings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `zoom-meetings` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: Overview (8 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 73 | `/hr/approvals` | Unified Decision Inbox & Approvals | Approval | 1. Mobile Full Screen | perm:`hrm.manage` | 2 | Spinner/Loading / Inline empty check / Toast error |
| 74 | `/hr/calendar` | Company Calendar | Calendar | 1. Mobile Full Screen | perm:`view` | 13 | Spinner/Loading / Inline empty check / Error UI + Toast |
| 75 | `/hr/chat` | Video Call | Chat | 1. Mobile Full Screen | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 76 | `/hr/chat/calls` | Video Call | Chat | 5. Nested Tab or Subview | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 77 | `/hr/chat/contacts` | Video Call | Chat | 5. Nested Tab or Subview | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 78 | `/hr/chat/groups` | Video Call | Chat | 5. Nested Tab or Subview | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 79 | `/hr/dashboard` | Dashboard | Dashboard | 1. Mobile Full Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 80 | `/hr/requests/profile-changes` | Profile Change Requests Queue | Approval | 5. Nested Tab or Subview | perm:`hrm.employees.view` | 3 | Skeleton / Inline empty check / Toast error |

#### `/hr/approvals` — Unified Decision Inbox & Approvals
- **Source File:** `CMS/src/app/(workspace)/hr/approvals/page.tsx` (442 lines)
- **Navigation Group:** Overview → Approval (Direct Sidebar Item)
- **Purpose:** Consolidated queue across Time Off, Attendance Corrections, Shift Swaps, Payroll Runs, Offers, and Compliance Alerts.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Module, Item & Summary, Status, Created, Action) · **Charts:** None
- **Filters & Search:** Search, Status
- **Buttons & Actions:** setStatusFilter(st)} >, setSelectedItem(item)}> Inspect, Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/figma-suite/inbox/unified`; `POST /api/v1/figma-suite/inbox/unified/:param/:param/decision`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hrm.manage`
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/calendar` — Company Calendar
- **Source File:** `CMS/src/app/(workspace)/hr/calendar/page.tsx` (8 lines) · **Dependencies:** `components/calendar/unified-calendar-app.tsx`, `components/calendar/organization-member-selector.tsx`
- **Navigation Group:** Overview → Calendar (Direct Sidebar Item)
- **Purpose:** HR Overview screen (Company Calendar) that supports creation/editing forms.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(14), Date/Range, Status
- **Buttons & Actions:** Today, Export CSV, setNewCategoryModalOpen(false)}> Cancel, setCreateModalOpen(false)}> Cancel, setDetailsModalOpen(false)}> Close, setIsEditingEvent(false)}> Cancel, Cancel Event, setAuditModalOpen(false)}> Close
- **Forms & Inputs:** Reminder Date, Reminder Time, Status:, Source:, Category Name, Select Badge Color, Event Title, Date, Category, Start Time (+4 more)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/calendar/categories`; `GET /api/calendar/rooms`; `GET /api/calendar/events?startDate&endDate`; `GET /api/v1/:param?startDate&endDate` `[CHECK/UNMATCHED]`; `POST /api/calendar/categories`; `POST /api/calendar/events`; `PUT /api/calendar/events/:param`; `DELETE /api/calendar/events/:param`; `POST /api/calendar/events/:param/cancel`; `POST /api/calendar/events/:param/rsvp`; `POST /api/calendar/events/:param/share`; `DELETE /api/calendar/events/:param/share/:param`; `GET /api/calendar/events/:param/audit-logs`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `view`
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/chat` — Video Call
- **Source File:** `CMS/src/app/(workspace)/hr/chat/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
- **Navigation Group:** Overview → Chat (Direct Sidebar Item)
- **Purpose:** No colleagues found in this tenant directory.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Contact / Colleague, Direction, Call Type, Status, Duration, Date & Time, Actions) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(13), Date/Range
- **Buttons & Actions:** refetchConversations()}> Retry, refetchGroups()}> Retry, setCreateGroupOpen(true)} > Create Group, refetchContacts()}> Retry, setViewCallerDetails(call)} >, refetchMessages()}> Retry, setReplyingToMessage(null)} >, Start, setCreateGroupOpen(false)}> Cancel, setSelectedAddMemberIds([])} > Reset (+2 more)
- **Forms & Inputs:** Group Avatar (Optional), Microphone Input, Camera, Speaker Output, Question, Options, Meeting Title, Description / Agenda, Start Date & Time, End Date & Time (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Start New Direct Chat, Create Chat Group, Join Group via Invite Token, Edit Message, Caller Details (+1 more) · **Tabs:** None
- **API Endpoints:** `GET /api/chat/presence`; `GET /api/chat/contacts`; `GET /api/chat/search?q&limit`; `GET /api/chat/hrms/group-templates`; `GET /api/chat/conversations`; `GET /api/chat/groups`; `GET /api/chat/calls`; `GET /api/chat/conversations/:param/messages?limit`; `POST /api/chat/messages/delivered`; `POST /api/chat/conversations/:param/read`; `GET /api/chat/participant/:param`; `GET /api/chat/groups/:param/activity`; `POST /api/calls/:param/invite-colleague`; `POST /api/chat/meetings/start`; `POST /api/chat/meetings/:param/end`; `POST /api/chat/messages`; `GET /api/calls/ice-servers`; `GET /api/chat/conversations/:param/messages:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `view`
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/chat/calls` — Video Call
- **Source File:** `CMS/src/app/(workspace)/hr/chat/calls/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
- **Navigation Group:** Overview → Chat (Sub-route / Deep Link)
- **Purpose:** No colleagues found in this tenant directory.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Contact / Colleague, Direction, Call Type, Status, Duration, Date & Time, Actions) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(13), Date/Range
- **Buttons & Actions:** refetchConversations()}> Retry, refetchGroups()}> Retry, setCreateGroupOpen(true)} > Create Group, refetchContacts()}> Retry, setViewCallerDetails(call)} >, refetchMessages()}> Retry, setReplyingToMessage(null)} >, Start, setCreateGroupOpen(false)}> Cancel, setSelectedAddMemberIds([])} > Reset (+2 more)
- **Forms & Inputs:** Group Avatar (Optional), Microphone Input, Camera, Speaker Output, Question, Options, Meeting Title, Description / Agenda, Start Date & Time, End Date & Time (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Start New Direct Chat, Create Chat Group, Join Group via Invite Token, Edit Message, Caller Details (+1 more) · **Tabs:** None
- **API Endpoints:** `GET /api/chat/presence`; `GET /api/chat/contacts`; `GET /api/chat/search?q&limit`; `GET /api/chat/hrms/group-templates`; `GET /api/chat/conversations`; `GET /api/chat/groups`; `GET /api/chat/calls`; `GET /api/chat/conversations/:param/messages?limit`; `POST /api/chat/messages/delivered`; `POST /api/chat/conversations/:param/read`; `GET /api/chat/participant/:param`; `GET /api/chat/groups/:param/activity`; `POST /api/calls/:param/invite-colleague`; `POST /api/chat/meetings/start`; `POST /api/chat/meetings/:param/end`; `POST /api/chat/messages`; `GET /api/calls/ice-servers`; `GET /api/chat/conversations/:param/messages:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `view`
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/chat/contacts` — Video Call
- **Source File:** `CMS/src/app/(workspace)/hr/chat/contacts/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
- **Navigation Group:** Overview → Chat (Sub-route / Deep Link)
- **Purpose:** No colleagues found in this tenant directory.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Contact / Colleague, Direction, Call Type, Status, Duration, Date & Time, Actions) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(13), Date/Range
- **Buttons & Actions:** refetchConversations()}> Retry, refetchGroups()}> Retry, setCreateGroupOpen(true)} > Create Group, refetchContacts()}> Retry, setViewCallerDetails(call)} >, refetchMessages()}> Retry, setReplyingToMessage(null)} >, Start, setCreateGroupOpen(false)}> Cancel, setSelectedAddMemberIds([])} > Reset (+2 more)
- **Forms & Inputs:** Group Avatar (Optional), Microphone Input, Camera, Speaker Output, Question, Options, Meeting Title, Description / Agenda, Start Date & Time, End Date & Time (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Start New Direct Chat, Create Chat Group, Join Group via Invite Token, Edit Message, Caller Details (+1 more) · **Tabs:** None
- **API Endpoints:** `GET /api/chat/presence`; `GET /api/chat/contacts`; `GET /api/chat/search?q&limit`; `GET /api/chat/hrms/group-templates`; `GET /api/chat/conversations`; `GET /api/chat/groups`; `GET /api/chat/calls`; `GET /api/chat/conversations/:param/messages?limit`; `POST /api/chat/messages/delivered`; `POST /api/chat/conversations/:param/read`; `GET /api/chat/participant/:param`; `GET /api/chat/groups/:param/activity`; `POST /api/calls/:param/invite-colleague`; `POST /api/chat/meetings/start`; `POST /api/chat/meetings/:param/end`; `POST /api/chat/messages`; `GET /api/calls/ice-servers`; `GET /api/chat/conversations/:param/messages:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `view`
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/chat/groups` — Video Call
- **Source File:** `CMS/src/app/(workspace)/hr/chat/groups/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
- **Navigation Group:** Overview → Chat (Sub-route / Deep Link)
- **Purpose:** No colleagues found in this tenant directory.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Contact / Colleague, Direction, Call Type, Status, Duration, Date & Time, Actions) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(13), Date/Range
- **Buttons & Actions:** refetchConversations()}> Retry, refetchGroups()}> Retry, setCreateGroupOpen(true)} > Create Group, refetchContacts()}> Retry, setViewCallerDetails(call)} >, refetchMessages()}> Retry, setReplyingToMessage(null)} >, Start, setCreateGroupOpen(false)}> Cancel, setSelectedAddMemberIds([])} > Reset (+2 more)
- **Forms & Inputs:** Group Avatar (Optional), Microphone Input, Camera, Speaker Output, Question, Options, Meeting Title, Description / Agenda, Start Date & Time, End Date & Time (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Start New Direct Chat, Create Chat Group, Join Group via Invite Token, Edit Message, Caller Details (+1 more) · **Tabs:** None
- **API Endpoints:** `GET /api/chat/presence`; `GET /api/chat/contacts`; `GET /api/chat/search?q&limit`; `GET /api/chat/hrms/group-templates`; `GET /api/chat/conversations`; `GET /api/chat/groups`; `GET /api/chat/calls`; `GET /api/chat/conversations/:param/messages?limit`; `POST /api/chat/messages/delivered`; `POST /api/chat/conversations/:param/read`; `GET /api/chat/participant/:param`; `GET /api/chat/groups/:param/activity`; `POST /api/calls/:param/invite-colleague`; `POST /api/chat/meetings/start`; `POST /api/chat/meetings/:param/end`; `POST /api/chat/messages`; `GET /api/calls/ice-servers`; `GET /api/chat/conversations/:param/messages:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `view`
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/dashboard` — Dashboard
- **Source File:** `CMS/src/app/(workspace)/hr/dashboard/page.tsx` (8 lines)
- **Navigation Group:** Overview → Dashboard (Direct Sidebar Item)
- **Purpose:** HR Overview screen (Dashboard) that renders workspace view.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/requests/profile-changes` — Profile Change Requests Queue
- **Source File:** `CMS/src/app/(workspace)/hr/requests/profile-changes/page.tsx` (617 lines)
- **Navigation Group:** Overview → Approval (Direct Sidebar Item)
- **Purpose:** Review, verify, and approve employee profile change submissions across the organization.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Review Queue
- **Tables / Lists & Charts:** Data Table (Employee, Category, Requested Changes, Document Proof, Submitted Date, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1)
- **Buttons & Actions:** } > All, } > Pending ( ), } > Needs Correction ( ), } > Approved ( ), } > Rejected ( ), setPage((p) => p - 1)} > Previous, = pagination.totalPages} onClick= > Next, setIsReviewOpen(false)}> Close, handleExecuteReview("reject")} > Reject
- **Forms & Inputs:** Review Comments & Justification
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/requests/profile-changes/summary`; `GET /api/v1/hr/requests/profile-changes`; `POST /api/v1/hr/requests/profile-changes/:param/action`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hrm.employees.view`
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: Reports & Analytics (2 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 81 | `/hr/ai-agents` | AI Agent Governance & 7-Day Undo Ledger | AI Agents & 7-Day Undo | 2. Mobile Simplified Screen | HR/Admin RBAC | 5 | Skeleton / Inline empty check / Toast error |
| 82 | `/hr/analytics/people-ai` | HR Analytics & Workforce Intelligence | People Analytics & AI | 3. Mobile Read-only Screen | HR/Admin RBAC | 3 | Skeleton / Inline empty check / Toast error |

#### `/hr/ai-agents` — AI Agent Governance & 7-Day Undo Ledger
- **Source File:** `CMS/src/app/(workspace)/hr/ai-agents/page.tsx` (438 lines)
- **Navigation Group:** Reports & Analytics → AI Agents & 7-Day Undo (Direct Sidebar Item)
- **Purpose:** Monitor autonomous HR agents, enforce per-run safety limits & auto-pause guardrails, and reverse any agent action within 7 days.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (When, Agent, Action & Evidence, Status, Reversal) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** setUndoTarget(row)} > Undo, askPolicyMutation.mutate()} disabled= >, setSelectedAgent(null)}>Cancel, setUndoTarget(null)}>Keep Action
- **Forms & Inputs:** Max Change Per Payslip (Monetary Cap), Max Actions Per Run, Audit Reason
- **Modals / Dialogs & Tabs:** **Modals:** Undo AI Agent Action? · **Tabs:** None
- **API Endpoints:** `GET /api/v1/figma-suite/agents/overview`; `PUT /api/v1/figma-suite/agents/:param/config`; `POST /api/v1/figma-suite/agents/actions/:param/undo`; `POST /api/v1/figma-suite/policy-assistant/ask`; `POST /api/v1/figma-suite/agents/actions/record`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/analytics/people-ai` — HR Analytics & Workforce Intelligence
- **Source File:** `CMS/src/app/(workspace)/hr/analytics/people-ai/page.tsx` (741 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Reports & Analytics → People Analytics & AI (Direct Sidebar Item)
- **Purpose:** Predictive retention, engagement eNPS, diversity telemetry, department CTC burn, and AI natural-language queries.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Tenure, Risk Signals, Flight Score, Department, Headcount, Monthly CTC) · **Charts:** ApexChart
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Open Marketplace, refetch()}>Retry, setExportOpen(false)}> Cancel, Download Report
- **Forms & Inputs:** Format, Risk Band Scope, Schedule Recurring Report Delivery (05.8)
- **Modals / Dialogs & Tabs:** **Modals:** Export HR Analytics Report · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/people-analytics-ai/overview`; `POST /api/v1/hr/people-analytics-ai/ask`; `POST /api/v1/figma-suite/analytics/schedules`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast

### Section: Settings & Administration (4 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 83 | `/hr/integrations/enterprise` | Enterprise Integrations (SSO, Bank H2H, Tally/Zoho & ChatOps) | Enterprise Integrations | 6. Desktop-only Configuration | HR/Admin RBAC | 3 | Spinner/Loading / Inline empty check / Toast error |
| 84 | `/hr/settings` | Organization & System Settings | Company Profile | 6. Desktop-only Configuration | HR/Admin RBAC | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 85 | `/hr/settings/hr-policies` | Access Denied | Company Profile | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 86 | `/hr/settings/reminders` | Internal Reminders & Automated Watchers | Company Profile | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |

#### `/hr/integrations/enterprise` — Enterprise Integrations (SSO, Bank H2H, Tally/Zoho & ChatOps)
- **Source File:** `CMS/src/app/(workspace)/hr/integrations/enterprise/page.tsx` (166 lines)
- **Navigation Group:** Settings & Administration → Enterprise Integrations (Direct Sidebar Item)
- **Purpose:** Configure SAML/OIDC SSO providers and export Bank Host-to-Host NEFT salary files, TallyPrime Payroll XML, Zoho Books journals, and Slack/Teams cards.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Recent Export &amp; Sync Jobs
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Open Marketplace, setSelectedJob(j)}>Inspect
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/enterprise-integrations/overview`; `PUT /api/v1/hr/enterprise-integrations/configs/:param`; `POST /api/v1/hr/enterprise-integrations/export`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/settings` — Organization & System Settings
- **Source File:** `CMS/src/app/(workspace)/hr/settings/page.tsx` (3213 lines) · **Dependencies:** `components/workspace-admin-settings.tsx`, `components/custom-domain-settings.tsx`, `components/settings/workspace-branding-settings.tsx`, `components/settings/company-profile-settings.tsx`, `components/invoices/invoice-creator-view.tsx`, `components/settings/shared-settings-shell.tsx`, `components/settings/settings-nested-nav.tsx`, `components/settings/secret-field.tsx`
- **Navigation Group:** Settings & Administration → Company Profile (Direct Sidebar Item)
- **Purpose:** Configure default office work timings, leave categories, company profile, and HRMS portal modules.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Invoice Financial Summary, General & Localization, Branding & Appearance, Bank Wire Settlement, Security & Authentication Controls, Integration Hub, Platform System & Maintenance
- **Tables / Lists & Charts:** Data Table (Target Module, Field Label, Data Type, Options / Schema, Mandatory, Actions, Role, Users (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(29), Date/Range
- **Buttons & Actions:** }>Cancel, Manage Authenticator App (2FA), Configure Authenticator App (2FA), Read 2FA Setup Guide, Open AI Studio, setSetupStep(1)} className="text-xs"> Back, setIsAddCustomFieldOpen(false)}> Cancel, Save Custom Field, Create Role, setSelectedPerms(new Set())} > Clear All (+2 more)
- **Forms & Inputs:** Leave Type Name, Days / Year, Badge Color, Organization Legal Name, Workspace Identifier / Slug, Default AI Engine Provider, OpenAI Secret API Key, ChatGPT Model, Gemini API Key, Gemini Model (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Assign Workspace Role · **Tabs:** Workspace Address, Custom Domain, Workspace Branding, General Info, Brand, Locale, Invoice, Email
- **API Endpoints:** `GET /api/v1/cms/pages/tenant-:param-ai-keys` `[CHECK/UNMATCHED]`; `PUT /api/v1/cms/pages/tenant-:param-ai-keys` `[CHECK/UNMATCHED]`; `POST /api/v1/ai/settings`; `GET /api/v1/cms/pages/tenant-:param-approval-workflows` `[CHECK/UNMATCHED]`; `PUT /api/v1/cms/pages/tenant-:param-approval-workflows` `[CHECK/UNMATCHED]`; `GET /api/v1/cms/pages/tenant-:param-salary-settings` `[CHECK/UNMATCHED]`; `PUT /api/v1/cms/pages/tenant-:param-salary-settings` `[CHECK/UNMATCHED]`; `GET /api/v1/cms/pages/tenant-:param-invoice-settings` `[CHECK/UNMATCHED]`; `PUT /api/v1/cms/pages/tenant-:param-invoice-settings` `[CHECK/UNMATCHED]`; `PUT /api/v1/v1/settings/TENANT/payments?tenantId` `[CHECK/UNMATCHED]`; `GET /api/v1/cms/pages/tenant-:param-custom-fields` `[CHECK/UNMATCHED]`; `PUT /api/v1/cms/pages/tenant-:param-custom-fields` `[CHECK/UNMATCHED]`; `GET /api/v1/auth/2fa/status`; `GET /api/v1/shifts`; `PUT /api/v1/shifts/:param`; `POST /api/v1/shifts`; `PUT /api/v1/auth/tenant`; `GET /api/v1/employees/departments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/settings/hr-policies` — Access Denied
- **Source File:** `CMS/src/app/(workspace)/hr/settings/hr-policies/page.tsx` (8 lines) · **Dependencies:** `components/settings/tenant-system-settings-console.tsx`, `components/access-denied.tsx`, `components/settings/brand-image-crop-dialog.tsx`
- **Navigation Group:** Settings & Administration → Company Profile (Sub-route / Deep Link)
- **Purpose:** All IPs are currently permitted.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, IP Address, Label, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(14)
- **Buttons & Actions:** Open Workspace Settings, Open HRM Setup, setBrand((p) => ( ))}>, setSampleAmount("1234.56")} > Reset, Add My Current IP, setIpModalOpen(false)}> Cancel, Save IP, Back to Dashboard, Auto-Fit Logo, Cancel (+1 more)
- **Forms & Inputs:** Default Language, Date Format, Time Format, Default Timezone, Registration Number, Company Address, Country, State, City, Zip Code (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/workspace/system-settings/my-ip`; `PUT /api/v1/workspace/system-settings/:param`; `POST /api/v1/workspace/system-settings/brand/upload`; `POST /api/v1/workspace/system-settings/test-email`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/settings/reminders` — Internal Reminders & Automated Watchers
- **Source File:** `CMS/src/app/(workspace)/hr/settings/reminders/page.tsx` (467 lines)
- **Navigation Group:** Settings & Administration → Company Profile (Sub-route / Deep Link)
- **Purpose:** Contextual entity-linked reminders, automated due-date watchers, and team notification triggers.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range, Status
- **Buttons & Actions:** setStatusFilter(s)} >, setPriorityFilter(p)} >, completeMutation.mutate(r.id)} > Mark Done, dismissMutation.mutate(r.id)} > Dismiss, setShowCreateModal(false)}> Cancel
- **Forms & Inputs:** Entity Type, Priority, Reference ID (e.g. INV-1002, EMP-401), Due Date, Reminder Message & Details
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/internal-reminders` `[CHECK/UNMATCHED]`; `POST /api/v1/internal-reminders` `[CHECK/UNMATCHED]`; `PUT /api/v1/internal-reminders/:param/complete` `[CHECK/UNMATCHED]`; `PUT /api/v1/internal-reminders/:param/dismiss` `[CHECK/UNMATCHED]`; `POST /api/v1/internal-reminders/scan-due-dates` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast

### Section: Talent & Growth (76 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 87 | `/hr/lifecycle` | Probation Tracking | Employee Lifecycle | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Skeleton / None / Minimal |
| 88 | `/hr/lifecycle/awards` | Award | Employee Lifecycle | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 89 | `/hr/lifecycle/complaints` | Complaints | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 90 | `/hr/lifecycle/exit-intelligence` | Exit 2.0 — Notice Buyout, Exit Interviews & Alumni Network | Exit 2.0 & Alumni | 8. Add-on Restricted | addon:`exit-intelligence` | 3 | Spinner/Loading / Inline empty check / Toast error |
| 91 | `/hr/lifecycle/exits` | Exit Clearances & Multi-Department Offboarding | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 92 | `/hr/lifecycle/notice-period` | Notice Period & Offboarding Tracker | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 93 | `/hr/lifecycle/probation` | Probation & Confirmation Management | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 94 | `/hr/lifecycle/promotions` | Promotions | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 95 | `/hr/lifecycle/resignations` | Resignations | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 96 | `/hr/lifecycle/terminations` | Terminations | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 97 | `/hr/lifecycle/transfers` | Employee Transfers | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 98 | `/hr/lifecycle/trips` | Trips | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 99 | `/hr/lifecycle/trips/[id]/expenses` | No results found. | Employee Lifecycle | 2. Mobile Simplified Screen | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 100 | `/hr/lifecycle/warnings` | Warnings | Employee Lifecycle | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 101 | `/hr/performance` | Cycle Basics & Participants | Performance Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 5 | Skeleton / Inline empty check / Toast error |
| 102 | `/hr/performance/appraisals` | Enterprise Appraisal Cycle Engine | Performance Management | 8. Add-on Restricted | addon:`appraisal-cycles` | 7 | Skeleton / Inline empty check / Toast error |
| 103 | `/hr/performance/cycles` | Review Cycles | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 104 | `/hr/performance/feedback` | Continuous Feedback & 1:1 Notes | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / Inline empty check / Toast error |
| 105 | `/hr/performance/goal-types` | Goal Types | Performance Management | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 106 | `/hr/performance/goals` | Employee Goals | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Inline empty check / Toast error |
| 107 | `/hr/performance/indicator-categories` | Indicator Categories | Performance Management | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 108 | `/hr/performance/indicators` | Indicators | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Inline empty check / Toast error |
| 109 | `/hr/performance/pip` | Performance Improvement Plans (PIP) | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 110 | `/hr/performance/reviews` | Employee Reviews | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 111 | `/hr/performance/reviews/[id]` | Review Details | Performance Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Spinner/Loading / Inline empty check / Minimal |
| 112 | `/hr/performance/reviews/[id]/conduct` | Conduct Performance Review | Performance Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 2 | Spinner/Loading / None / Toast error |
| 113 | `/hr/performance/reviews/schedule` | Schedule Employee Review | Performance Management | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | None/Static / Inline empty check / Toast error |
| 114 | `/hr/recruitment` | Job Postings | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 4 | Skeleton / Inline empty check / Minimal |
| 115 | `/hr/recruitment/assessments` | Candidate Assessments | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Skeleton / Inline empty check / Toast error |
| 116 | `/hr/recruitment/campus` | Campus Hiring & Placement Drives | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 117 | `/hr/recruitment/candidate-onboarding` | Candidate Onboarding | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Skeleton / Inline empty check / Toast error |
| 118 | `/hr/recruitment/candidate-onboarding/[id]` | Onboarding Details | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 2 | Skeleton / Inline empty check / Toast error |
| 119 | `/hr/recruitment/candidate-sources` | Manage sources used to track where candidates come from. | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 2 | Skeleton / Animated <EmptyState> / Toast error |
| 120 | `/hr/recruitment/candidates` | View Candidate | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Skeleton / Inline empty check / Toast error |
| 121 | `/hr/recruitment/candidates/[id]` | [Id] | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Skeleton / None / Minimal |
| 122 | `/hr/recruitment/career` | Career Site & Public Job Portal | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | None/Static / Animated <EmptyState> / Minimal |
| 123 | `/hr/recruitment/career-site` | Career Site & Public Job Portal | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | None/Static / Animated <EmptyState> / Minimal |
| 124 | `/hr/recruitment/check-items` | Checklist Items | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Skeleton / Inline empty check / Toast error |
| 125 | `/hr/recruitment/dashboard` | Recruitment Dashboard | Recruitment | 3. Mobile Read-only Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 126 | `/hr/recruitment/interview-rounds` | Interview Rounds | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Skeleton / Inline empty check / Toast error |
| 127 | `/hr/recruitment/interview-types` | Manage interview types used in your recruitment process. | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 2 | Skeleton / Animated <EmptyState> / Toast error |
| 128 | `/hr/recruitment/interviews` | View Interview | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 8 | Skeleton / Inline empty check / Toast error |
| 129 | `/hr/recruitment/interviews/[id]` | Interview Details | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 2 | Skeleton / Inline empty check / Toast error |
| 130 | `/hr/recruitment/job-categories` | Job Categories | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Skeleton / Animated <EmptyState> / Toast error |
| 131 | `/hr/recruitment/job-locations` | Job Locations | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 5 | Skeleton / Inline empty check / Toast error |
| 132 | `/hr/recruitment/job-postings` | Job Postings | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Skeleton / Inline empty check / Toast error |
| 133 | `/hr/recruitment/job-postings/[id]` | [Id] | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Skeleton / Inline empty check / Minimal |
| 134 | `/hr/recruitment/job-postings/[id]/edit` | Bold | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 7 | Skeleton / Inline empty check / Toast error |
| 135 | `/hr/recruitment/job-postings/new` | Bold | Recruitment | 4. Modal or Bottom Sheet | HR/Admin RBAC | 7 | Skeleton / Inline empty check / Toast error |
| 136 | `/hr/recruitment/job-types` | Manage job types such as full-time, part-time, and contract. | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 2 | Skeleton / Animated <EmptyState> / Toast error |
| 137 | `/hr/recruitment/locations` | Locations | Recruitment | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 138 | `/hr/recruitment/offer-templates` | Offer Templates | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 8 | Skeleton / Inline empty check / Toast error |
| 139 | `/hr/recruitment/offer-templates/[id]` | View Offer Template | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 3 | Skeleton / Inline empty check / Toast error |
| 140 | `/hr/recruitment/offer-templates/[id]/edit` | Edit | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 3 | Skeleton / None / Toast error |
| 141 | `/hr/recruitment/offer-templates/new` | New | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 3 | Skeleton / None / Toast error |
| 142 | `/hr/recruitment/offers` | Offers | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 9 | Skeleton / Inline empty check / Toast error |
| 143 | `/hr/recruitment/offers/[id]` | Offer Details | Recruitment | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Skeleton / None / Minimal |
| 144 | `/hr/recruitment/onboarding` | Candidate Onboarding | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Skeleton / Inline empty check / Toast error |
| 145 | `/hr/recruitment/onboarding-checklists` | Onboarding Checklists | Recruitment | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Skeleton / Inline empty check / Toast error |
| 146 | `/hr/recruitment/pipeline` | Recruitment Kanban Pipeline | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / Inline empty check / Toast error |
| 147 | `/hr/recruitment/preboarding` | Pre-boarding, Candidate Portal & India KYC / BGV | Recruitment | 8. Add-on Restricted | addon:`preboarding-bgv` | 7 | Spinner/Loading / Inline empty check / Toast error |
| 148 | `/hr/recruitment/referrals` | Employee Referrals Program | Recruitment | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 149 | `/hr/recruitment/rounds` | Rounds | Recruitment | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | Spinner/Loading / None / Minimal |
| 150 | `/hr/talent/succession-skills` | Succession Planning & Skills Matrix | Succession & Skills | 8. Add-on Restricted | addon:`succession-skills` | 5 | Spinner/Loading / Inline empty check / Toast error |
| 151 | `/hr/training` | Employee Trainings | Training & Development | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Skeleton / Inline empty check / Minimal |
| 152 | `/hr/training/certifications` | Certification & Skills Tracking | Training & Development | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 153 | `/hr/training/employee-trainings` | Employee Trainings | Training & Development | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 154 | `/hr/training/employee-trainings/[id]` | Training Details | Training & Development | 2. Mobile Simplified Screen | HR/Admin RBAC | 2 | Spinner/Loading / Inline empty check / Toast error |
| 155 | `/hr/training/employee-trainings/dashboard` | Training Dashboard | Training & Development | 3. Mobile Read-only Screen | HR/Admin RBAC | 1 | Spinner/Loading / Inline empty check / Minimal |
| 156 | `/hr/training/programs` | Training Programs | Training & Development | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 157 | `/hr/training/programs/[id]` | [Id] | Training & Development | 2. Mobile Simplified Screen | HR/Admin RBAC | 1 | Spinner/Loading / None / Minimal |
| 158 | `/hr/training/sessions` | Training Sessions | Training & Development | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Inline empty check / Toast error |
| 159 | `/hr/training/sessions/[id]` | [Id] | Training & Development | 2. Mobile Simplified Screen | HR/Admin RBAC | 3 | Spinner/Loading / Inline empty check / Toast error |
| 160 | `/hr/training/trainings` | Employee Trainings | Training & Development | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 161 | `/hr/training/types` | Training Types | Training & Development | 6. Desktop-only Configuration | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 162 | `/hr/workforce-planning` | Workforce Planning & Position Management | Workforce Planning | 8. Add-on Restricted | addon:`workforce-planning` | 4 | Spinner/Loading / Inline empty check / Toast error |

#### `/hr/lifecycle` — Probation Tracking
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/page.tsx` (223 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Orchestrate probation reviews, promotions, transfers, recognition awards, disciplinary cases, and offboarding.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Promotions, Exit Clearance
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/lifecycle/overview`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/lifecycle/awards` — Award
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/awards/page.tsx` (14 lines)
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Route alias/redirect to `/hr/awards`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/awards`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/lifecycle/complaints` — Complaints
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/complaints/page.tsx` (1478 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** View and manage employee complaints and grievances.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Complainant, Against, Type, Documents, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Date/Range
- **Buttons & Actions:** Clear, Filters, setViewItem(c)} >, handleOpenEdit(c)} >, setDeleteTarget(c)} >, setIsFormOpen(false)}> Cancel, setStatusModalItem(null)}> Cancel, setAssignModalItem(null)}> Cancel, setResolveModalItem(null)}> Cancel, setFollowUpModalItem(null)}> Cancel
- **Forms & Inputs:** Against, Resolution Deadline, Investigation Notes, Resolution Action, Resolution Date, Follow-up Action, Follow-up Date, Feedback (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Change Complaint Status, Assign Complaint, Resolve Complaint, Update Follow-up Information · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/lifecycle/complaints/:param`; `PATCH /api/v1/hr/lifecycle/complaints/:param/status`; `PATCH /api/v1/hr/lifecycle/complaints/:param/assign`; `PUT /api/v1/hr/lifecycle/complaints/:param/resolve`; `PATCH /api/v1/hr/lifecycle/complaints/:param/follow-up`; `DELETE /api/v1/hr/lifecycle/complaints/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/exit-intelligence` — Exit 2.0 — Notice Buyout, Exit Interviews & Alumni Network
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/exit-intelligence/page.tsx` (437 lines)
- **Navigation Group:** Talent & Growth → Exit 2.0 & Alumni (Direct Sidebar Item)
- **Purpose:** Calculate notice-period shortfall buyouts, track structured exit interview attrition drivers, govern rehire eligibility, and cultivate boomerang alumni.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Attrition Root-Cause Breakdown, Exit Intelligence &amp; Boomerang Alumni Directory
- **Tables / Lists & Charts:** Data Table (Alumni / Dept, Exit Reason &amp; Ratings, Notice Buyout, Rehire &amp; Boomerang, Action) · **Charts:** None
- **Filters & Search:** Dropdowns(3)
- **Buttons & Actions:** Open Marketplace, refetch()}>Retry, setLogOpen(false)}>Cancel
- **Forms & Inputs:** Departing Employee, Required Notice (d), Served Days, Monthly Base, Primary Exit Reason, Rehire Eligibility, Experience Rating (1–5), Manager Rating (1–5), Personal Alumni Email
- **Modals / Dialogs & Tabs:** **Modals:** Log Exit Interview &amp; Notice Buyout · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/exit-intelligence/overview`; `POST /api/v1/hr/exit-intelligence/records`; `PATCH /api/v1/hr/exit-intelligence/records/:param/boomerang`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `exit-intelligence` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/exits` — Exit Clearances & Multi-Department Offboarding
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/exits/page.tsx` (302 lines)
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Sub-route / Deep Link)
- **Purpose:** Verify department sign-offs (IT, Finance, Admin, HR), collect company assets, and complete final termination.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Exit Cases, Clearances In Progress, Finalized & Deactivated, Exit Case Directory
- **Tables / Lists & Charts:** Data Table (Case Code, Employee, Exit Type, Last Working Day, Clearance Progress, Status, Action) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** setActiveExit(e)}> Checklist, setActiveExit(null)}> Close
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** Department Clearance Sign-offs · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/lifecycle/exits`; `GET /api/v1/hr/lifecycle/exits/:param/fnf-preview`; `PUT /api/v1/hr/lifecycle/exits/:param/checklist/:param`; `PUT /api/v1/hr/lifecycle/exits/:param/finalize`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/notice-period` — Notice Period & Offboarding Tracker
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/notice-period/page.tsx` (565 lines)
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Sub-route / Deep Link)
- **Purpose:** Monitor served vs remaining notice days, knowledge handover checklists, asset recovery, and departmental clearances.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Exit ID, Employee, Resignation Date, Last Working Day, Notice Progress, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range, Status
- **Buttons & Actions:** Exit Clearance, setIsAddModalOpen(false)}> Cancel, Register Notice, setSelectedExitForClearance(null)}> Close
- **Forms & Inputs:** Notice Duration (Days), Calculated Last Working Day
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/offboarding/exits`; `GET /api/v1/employees?limit`; `POST /api/v1/offboarding/exits`; `PUT /api/v1/offboarding/exits/:param/clearance`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/probation` — Probation & Confirmation Management
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/probation/page.tsx` (536 lines)
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Sub-route / Deep Link)
- **Purpose:** Monitor probation durations, evaluate milestone reviews, extend trial periods (up to 180 days), and issue automated confirmation letters.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Total Evaluations, Active Probations, Due in 30 Days, Overdue Decision, Confirmed
- **Tables / Lists & Charts:** Data Table (Employee, Department, Start Date, Expected End Date, Status, Extended Days, Rating, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range
- **Buttons & Actions:** setIsExtendOpen(false)}> Cancel, setIsConfirmOpen(false)}> Cancel, setViewRecord(null)}> Close
- **Forms & Inputs:** Extension Days, Justification & Improvement Plan, Performance Rating, Evaluation Remarks, Evaluation Notes & Audit Log
- **Modals / Dialogs & Tabs:** **Modals:** Extend Probation Period, Confirm Employee Appointment, Probation Record Details · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/lifecycle/probation/overview`; `GET /api/v1/hr/lifecycle/probation`; `PUT /api/v1/hr/lifecycle/probation/:param/extend`; `PUT /api/v1/hr/lifecycle/probation/:param/confirm`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/promotions` — Promotions
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/promotions/page.tsx` (988 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Manage employee promotions and career advancements.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Previous Designation, New Designation, Status, Document, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Add Promotion, Clear, Filters, setViewItem(p)} >, handleOpenEdit(p)} >, setDeleteTarget(p)} >, setIsFormOpen(false)}> Cancel, setStatusModalItem(null)}> Cancel
- **Forms & Inputs:** Reason for Promotion (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Update Promotion Status · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `GET /api/v1/hr/organization/designations?limit` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/lifecycle/promotions`; `PUT /api/v1/hr/lifecycle/promotions/:param`; `PATCH /api/v1/hr/lifecycle/promotions/:param/status`; `DELETE /api/v1/hr/lifecycle/promotions/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/resignations` — Resignations
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/resignations/page.tsx` (1035 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** View and manage employee resignation requests.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Notice Period, Status, Documents, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Notice Period Tracker, Clear, Filters, setViewItem(r)} >, handleOpenEdit(r)} >, setDeleteTarget(r)} >, setIsFormOpen(false)}> Cancel, setStatusModalItem(null)}> Cancel
- **Forms & Inputs:** Description, Exit Interview Date, Exit Feedback (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Change Resignation Status · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/lifecycle/resignations/:param`; `PATCH /api/v1/hr/lifecycle/resignations/:param/status`; `DELETE /api/v1/hr/lifecycle/resignations/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/terminations` — Terminations
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/terminations/page.tsx` (1049 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Manage employee termination records and details.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Type, Status, Documents, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Add Termination, Clear, Filters, setViewItem(t)} >, handleOpenEdit(t)} >, setDeleteTarget(t)} >, setIsFormOpen(false)}> Cancel, setStatusModalItem(null)}> Cancel
- **Forms & Inputs:** Notice Period, Description, Exit Interview Date, Exit Feedback (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Change Termination Status · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/lifecycle/terminations`; `GET /api/v1/hr/employees?limit`; `POST /api/v1/hr/lifecycle/terminations`; `PUT /api/v1/hr/lifecycle/terminations/:param`; `PATCH /api/v1/hr/lifecycle/terminations/:param/status`; `DELETE /api/v1/hr/lifecycle/terminations/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/transfers` — Employee Transfers
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/transfers/page.tsx` (1126 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Manage employee transfers between departments and branches.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, From → To, Status, Documents, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Clear, Filters, setViewItem(t)} >, handleOpenEdit(t)} >, setDeleteTarget(t)} >, setIsFormOpen(false)}> Cancel, } > Cancel
- **Forms & Inputs:** To Designation, Notes (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `GET /api/v1/hr/organization/branches?limit` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments?limit` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations?limit` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/lifecycle/transfers/:param`; `PATCH /api/v1/hr/lifecycle/transfers/:param/status`; `DELETE /api/v1/hr/lifecycle/transfers/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/trips` — Trips
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/trips/page.tsx` (1425 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Manage business trips and travel requests for employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Destination, Trip Period, Status, Advance, Expenses, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Date/Range
- **Buttons & Actions:** Clear, Filters, setViewItem(t)} >, handleOpenEdit(t)} >, setDeleteTarget(t)} >, setIsFormOpen(false)}> Cancel, setViewItem(null)}> Close, setTripStatusModal(null)}> Cancel, setAdvanceStatusModal(null)}> Cancel, setReimbStatusModal(null)}> Cancel
- **Forms & Inputs:** Description, Expected Outcomes, Advance Amount, Advance Status, Reimbursement Status, Trip Report (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Change Trip Status, Change Advance Status, Change Reimbursement Status · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/lifecycle/trips/:param`; `PATCH /api/v1/hr/lifecycle/trips/:param/status`; `PATCH /api/v1/hr/lifecycle/trips/:param/advance-status`; `PATCH /api/v1/hr/lifecycle/trips/:param/reimbursement-status`; `DELETE /api/v1/hr/lifecycle/trips/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/trips/[id]/expenses` — No results found.
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/trips/[id]/expenses/page.tsx` (546 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Sub-route / Deep Link)
- **Purpose:** Manage trip expenses and receipts.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Trip Details, Expense Summary, Expense List
- **Tables / Lists & Charts:** Data Table (#, Type, Date, Amount, Description, Reimbursable, Status, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range
- **Buttons & Actions:** Back, Add Expense, handleOpenEdit(exp)} >, setDeleteTarget(exp)} >, setIsModalOpen(false)}> Cancel
- **Forms & Inputs:** Description (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/lifecycle/trips/:param/expenses`; `POST /api/v1/hr/lifecycle/trips/:param/expenses`; `PUT /api/v1/hr/lifecycle/trips/:param/expenses/:param`; `DELETE /api/v1/hr/lifecycle/trips/:param/expenses/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/lifecycle/warnings` — Warnings
- **Source File:** `CMS/src/app/(workspace)/hr/lifecycle/warnings/page.tsx` (1360 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Manage formal warnings issued to employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Subject, Type, Severity, Status, Improvement Plan, Documents (+1 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Date/Range
- **Buttons & Actions:** Add Warning, Clear, Filters, setViewItem(w)} >, handleOpenEdit(w)} >, handleOpenStatusModal(w)} >, handleOpenPipModal(w)} >, setDeleteTarget(w)} >, setIsFormOpen(false)}> Cancel, setStatusModalItem(null)}> Cancel (+1 more)
- **Forms & Inputs:** Expiry Date, Description, Improvement Plan Goals, Improvement Plan Start Date, Improvement Plan End Date, Acknowledgment Date, Employee Response, Improvement Plan Progress (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Change Warning Status, Update Improvement Plan · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `POST /api/v1/hr/lifecycle/warnings`; `PUT /api/v1/hr/lifecycle/warnings/:param`; `PATCH /api/v1/hr/lifecycle/warnings/:param/status`; `PATCH /api/v1/hr/lifecycle/warnings/:param/improvement-plan`; `DELETE /api/v1/hr/lifecycle/warnings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance` — Cycle Basics & Participants
- **Source File:** `CMS/src/app/(workspace)/hr/performance/page.tsx` (487 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`, `components/humanizen/hz-performance-extras.tsx`
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Orchestrate appraisal cycles, corporate OKRs, continuous 360° feedback, calibration, and improvement plans.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Cycle Name, Period, Status, Employee, Cycle, Rating) · **Charts:** ApexChart, BarChart
- **Filters & Search:** Search, Dropdowns(1), Date/Range
- **Buttons & Actions:** Manage OKRs, Create Review Cycle, Open Reviews, Manage Goals, setStep((s) => (s - 1) as any)}> Back
- **Forms & Inputs:** Cycle Name, Cycle Frequency, Description, Participant Scope, Start Date, End Date, Self-Review Weight (%), Manager Review Weight (%)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/overview`; `GET /api/v1/hr/performance/cycles`; `GET /api/v1/hr/performance/reviews`; `GET /api/v1/hr/performance/goals`; `POST /api/v1/hr/performance/cycles`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/appraisals` — Enterprise Appraisal Cycle Engine
- **Source File:** `CMS/src/app/(workspace)/hr/performance/appraisals/page.tsx` (647 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Multi-stage appraisals (Self, Manager, Skip-Level, 360°), Bell-Curve Calibration & 9-Box Talent Grid.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Bell-Curve Distribution (Actual vs Target), Interactive 9-Box Talent Calibration Grid, Appraisal Participants &amp; Calibration Workbench
- **Tables / Lists & Charts:** Data Table (Employee, Manager / Skip, Self, 360°, Mgr, Weighted, Calibrated, 9-Box / Stage (+1 more)) · **Charts:** ApexChart
- **Filters & Search:** Search, Dropdowns(3), Date/Range
- **Buttons & Actions:** Open App Marketplace, Continuous Feedback, refetchCycles()}>Retry, Feed Into Compensation Cycle, refetchAnalytics()}>Retry, setCreateOpen(false)}>Cancel, setCalibrateTarget(null)}>Cancel
- **Forms & Inputs:** Cycle Name, Cycle Type, Financial Year, Start Date, End Date, Calibrated Rating (1–5), Potential (9-Box Axis), Calibration Notes (Fairness Checked)
- **Modals / Dialogs & Tabs:** **Modals:** Create Enterprise Appraisal Cycle, Calibrate 9-Box &amp; Final Rating · **Tabs:** None
- **API Endpoints:** `POST /api/v1/figma-suite/performance/lint-text`; `GET /api/v1/hr/appraisals/cycles`; `GET /api/v1/hr/appraisals/cycles/:param/analytics`; `POST /api/v1/hr/appraisals/cycles`; `POST /api/v1/hr/appraisals/cycles/:param/launch`; `POST /api/v1/hr/appraisals/cycles/:param/calibrate`; `POST /api/v1/hr/appraisals/cycles/:param/publish`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `appraisal-cycles` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/cycles` — Review Cycles
- **Source File:** `CMS/src/app/(workspace)/hr/performance/cycles/page.tsx` (497 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Manage performance review cycles and their schedules.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Status
- **Buttons & Actions:** Cancel, startEdit(cycle)} >, setDeleteTarget(cycle)} >, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Review Cycle · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/cycles`; `PUT /api/v1/hr/performance/cycles/:param`; `POST /api/v1/hr/performance/cycles`; `DELETE /api/v1/hr/performance/cycles/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/feedback` — Continuous Feedback & 1:1 Notes
- **Source File:** `CMS/src/app/(workspace)/hr/performance/feedback/page.tsx` (215 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Ongoing coaching, praise, and structured 1:1 notes.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Record Feedback / 1:1 Note
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(3)
- **Buttons & Actions:** App Marketplace, Appraisal Cycles, refetch()}>Retry
- **Forms & Inputs:** Employee, Category, Visibility, Message
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/appraisals/continuous-feedback`; `GET /api/v1/employees?status&limit`; `POST /api/v1/hr/appraisals/continuous-feedback`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/goal-types` — Goal Types
- **Source File:** `CMS/src/app/(workspace)/hr/performance/goal-types/page.tsx` (411 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Manage goal types used to categorize employee objectives.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Cancel, startEdit(gt)} >, setDeleteTarget(gt)} >, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Goal Type · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/goal-types`; `PUT /api/v1/hr/performance/goal-types/:param`; `POST /api/v1/hr/performance/goal-types`; `DELETE /api/v1/hr/performance/goal-types/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/goals` — Employee Goals
- **Source File:** `CMS/src/app/(workspace)/hr/performance/goals/page.tsx` (1057 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Set and track performance goals for your employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Days, Progress, Status) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Goal Types, Add Goal, Filters, setViewGoal(goal)} >, openEditModal(goal)} >, setDeleteGoal(goal)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setProgressGoal(null)}> Cancel, setDeleteGoal(null)}> Cancel
- **Forms & Inputs:** Description, Target, Progress (%) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Update Goal Progress, Delete Employee Goal · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `GET /api/v1/hr/performance/goal-types`; `PUT /api/v1/hr/performance/goals/:param`; `POST /api/v1/hr/performance/goals`; `PATCH /api/v1/hr/performance/goals/:param/progress`; `DELETE /api/v1/hr/performance/goals/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/indicator-categories` — Indicator Categories
- **Source File:** `CMS/src/app/(workspace)/hr/performance/indicator-categories/page.tsx` (607 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Manage categories used to group performance indicators.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2)
- **Buttons & Actions:** Add Category, setViewItem(cat)} >, openEdit(cat)} >, toggleStatusMutation.mutate(cat)} >, setDeleteTarget(cat)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Delete Indicator Category · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/indicator-categories`; `PUT /api/v1/hr/performance/indicator-categories/:param`; `POST /api/v1/hr/performance/indicator-categories`; `PATCH /api/v1/hr/performance/indicator-categories/:param/status`; `DELETE /api/v1/hr/performance/indicator-categories/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/indicators` — Indicators
- **Source File:** `CMS/src/app/(workspace)/hr/performance/indicators/page.tsx` (795 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Manage performance indicators used in employee evaluations.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Target Value, Status) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(4)
- **Buttons & Actions:** Indicator Categories, Add Indicator, Filters, setViewItem(ind)} >, openEdit(ind)} >, toggleStatusMutation.mutate(ind)} >, setDeleteTarget(ind)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Delete Performance Indicator · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/indicators`; `GET /api/v1/hr/performance/indicator-categories`; `PUT /api/v1/hr/performance/indicators/:param`; `POST /api/v1/hr/performance/indicators`; `PATCH /api/v1/hr/performance/indicators/:param/status`; `DELETE /api/v1/hr/performance/indicators/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/pip` — Performance Improvement Plans (PIP)
- **Source File:** `CMS/src/app/(workspace)/hr/performance/pip/page.tsx` (388 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Sub-route / Deep Link)
- **Purpose:** Structured performance coaching, objective milestones, checkpoint monitoring, and formal closure workflows.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Active Improvement Plans, Successfully Completed, Escalated / Unresolved
- **Tables / Lists & Charts:** Data Table (Employee, Period, Reason, Milestones / Action Plan, Status, Action) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range
- **Buttons & Actions:** setIsModalOpen(true)}> Initiate PIP, setIsModalOpen(false)}> Cancel, createMutation.mutate(formData)} >, setIsConcludeOpen(false)}> Cancel
- **Forms & Inputs:** Employee, Start Date, End Date, Performance Gaps / Reason, Action Plan & Required Milestones, Review Checkpoints, Final Outcome, Closing Evaluation & Notes (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Initiate Performance Improvement Plan, Conclude Performance Improvement Plan · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/pip`; `GET /api/v1/hr/employees?limit`; `POST /api/v1/hr/performance/pip`; `PUT /api/v1/hr/performance/pip/:param/conclude`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/reviews` — Employee Reviews
- **Source File:** `CMS/src/app/(workspace)/hr/performance/reviews/page.tsx` (889 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Manage performance reviews for your employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Reviewer, Review Cycle, Rating, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7), Date/Range
- **Buttons & Actions:** Reset, Filters, setDeleteTarget(review)} >, = totalPages} onClick= > Next », setScheduleOpen(false)} > Cancel, setStatusModalReview(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Interactive inputs (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Schedule Review, Change Review Status, Delete Performance Review · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `GET /api/v1/hr/performance/cycles`; `POST /api/v1/hr/performance/reviews`; `PATCH /api/v1/hr/performance/reviews/:param/status`; `DELETE /api/v1/hr/performance/reviews/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/reviews/[id]` — Review Details
- **Source File:** `CMS/src/app/(workspace)/hr/performance/reviews/[id]/page.tsx` (270 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Sub-route / Deep Link)
- **Purpose:** View the full results and feedback for this performance review.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/reviews/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/performance/reviews/[id]/conduct` — Conduct Performance Review
- **Source File:** `CMS/src/app/(workspace)/hr/performance/reviews/[id]/conduct/page.tsx` (368 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Sub-route / Deep Link)
- **Purpose:** Fill in and submit the performance review for this employee.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** submitMutation.mutate("in_progress")} >
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/reviews/:param`; `POST /api/v1/hr/performance/reviews/:param/conduct`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/performance/reviews/schedule` — Schedule Employee Review
- **Source File:** `CMS/src/app/(workspace)/hr/performance/reviews/schedule/page.tsx` (263 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Sub-route / Deep Link)
- **Purpose:** Schedule a new performance review for an employee.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(4), Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Status (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `GET /api/v1/hr/performance/cycles`; `POST /api/v1/hr/performance/reviews`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment` — Job Postings
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/page.tsx` (606 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** End-to-end talent acquisition pipeline from open requisitions and candidate screening to interviews and offers.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Role Title, Department, Openings, Status, Candidate, Applied Role, Applied On, Stage) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** View Candidates, Create Job, Manage Pipeline, Issue Offer, Create Job Posting, Manage Jobs, Full Pipeline, Manage
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/recruitment/interviews`; `GET /api/v1/hr/recruitment/offers`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/recruitment/assessments` — Candidate Assessments
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/assessments/page.tsx` (853 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** View and manage assessments assigned to candidates.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Comments
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/assessments`; `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/employees`; `PUT /api/v1/hr/recruitment/assessments/:param`; `POST /api/v1/hr/recruitment/assessments`; `DELETE /api/v1/hr/recruitment/assessments/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/campus` — Campus Hiring & Placement Drives
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/campus/page.tsx` (795 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Manage university recruitment campaigns, graduate student applications, technical evaluations, and campus offers.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Student Name, College / University, Branch & Year, Job Role, Recruiter, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6), Status
- **Buttons & Actions:** Export CSV, setAddOpen(false)}> Cancel, Enroll Candidate, setEditCandidate(null)}> Cancel, Save Changes, setDeleteConfirmId(null)}> Cancel
- **Forms & Inputs:** Email Address, Phone Number, College / University, Branch / Specialization, Graduation Year, Target Job Role, Initial Status, Status Stage, Assigned Recruiter
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/recruitment/campus-candidates`; `GET /api/employees`; `POST /api/recruitment/campus-candidates`; `PUT /api/recruitment/campus-candidates/:param`; `DELETE /api/recruitment/campus-candidates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/candidate-onboarding` — Candidate Onboarding
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/candidate-onboarding/page.tsx` (783 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Track and manage onboarding progress for new candidates.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/candidate-onboarding`; `GET /api/v1/hr/recruitment/onboarding-checklists`; `GET /api/v1/hr/employees`; `GET /api/v1/hr/recruitment/candidates`; `POST /api/v1/hr/recruitment/candidate-onboarding`; `PUT /api/v1/hr/recruitment/candidate-onboarding/:param`; `DELETE /api/v1/hr/recruitment/candidate-onboarding/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/candidate-onboarding/[id]` — Onboarding Details
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/candidate-onboarding/[id]/page.tsx` (228 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** View the onboarding checklist and progress for this candidate.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/candidate-onboarding/:param`; `PUT /api/v1/hr/recruitment/candidate-onboarding/:param/tasks/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/candidate-sources` — Manage sources used to track where candidates come from.
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/candidate-sources/page.tsx` (28 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/_components/split-master-crud.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Use the form on the left to add one.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `PUT /api/v1/:param/:param` `[CHECK/UNMATCHED]`; `DELETE /api/v1/:param/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/candidates` — View Candidate
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/candidates/page.tsx` (932 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** HR Talent & Growth screen (View Candidate) that lists/manages records, supports creation/editing forms.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Job, Source, Experience, Expected Salary, Status, Employee Converted, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Phone, Source, Experience (Years), Notice Period (Days), Current Salary, Expected Salary, Current Company, Location, Cover Letter
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/hr/recruitment/candidate-sources`; `PUT /api/v1/hr/recruitment/candidates/:param`; `POST /api/v1/hr/recruitment/candidates`; `POST /api/v1/hr/recruitment/candidates/:param/convert-to-employee`; `DELETE /api/v1/hr/recruitment/candidates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/candidates/[id]` — [Id]
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/candidates/[id]/page.tsx` (373 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Candidate profile
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/candidates/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/recruitment/career` — Career Site & Public Job Portal
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/career/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/career-site/page.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage public job visibility, branded tenant career portal URL, and inbound applicant ingestion.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Public Vacancies, Branded Careers URL, Inbound Ingestion, Security Isolation, Published Openings on Career Site
- **Tables / Lists & Charts:** Data Table (Job Title & Code, Department, Location, Openings, Career Portal Visibility, Actions) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Copy Public Portal URL
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/auth/me`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: Animated <EmptyState> | Error: Minimal | Success: Toast

#### `/hr/recruitment/career-site` — Career Site & Public Job Portal
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/career-site/page.tsx` (188 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Manage public job visibility, branded tenant career portal URL, and inbound applicant ingestion.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Public Vacancies, Branded Careers URL, Inbound Ingestion, Security Isolation, Published Openings on Career Site
- **Tables / Lists & Charts:** Data Table (Job Title & Code, Department, Location, Openings, Career Portal Visibility, Actions) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Copy Public Portal URL
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/auth/me`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: Animated <EmptyState> | Error: Minimal | Success: Toast

#### `/hr/recruitment/check-items` — Checklist Items
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/check-items/page.tsx` (713 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage individual items within onboarding checklists.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/check-items`; `GET /api/v1/hr/recruitment/onboarding-checklists`; `PUT /api/v1/hr/recruitment/check-items/:param`; `POST /api/v1/hr/recruitment/check-items`; `DELETE /api/v1/hr/recruitment/check-items/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/dashboard` — Recruitment Dashboard
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/dashboard/page.tsx` (8 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** HR Talent & Growth screen (Recruitment Dashboard) that renders workspace view.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/recruitment/interview-rounds` — Interview Rounds
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/interview-rounds/page.tsx` (667 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage interview rounds and stages in your hiring pipeline.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Job, Name) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/interview-rounds`; `GET /api/v1/hr/recruitment/job-postings`; `PUT /api/v1/hr/recruitment/interview-rounds/:param`; `POST /api/v1/hr/recruitment/interview-rounds`; `DELETE /api/v1/hr/recruitment/interview-rounds/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/interview-types` — Manage interview types used in your recruitment process.
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/interview-types/page.tsx` (28 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/_components/split-master-crud.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Use the form on the left to add one.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `PUT /api/v1/:param/:param` `[CHECK/UNMATCHED]`; `DELETE /api/v1/:param/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/interviews` — View Interview
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/interviews/page.tsx` (1213 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** HR Talent & Growth screen (View Interview) that lists/manages records, supports creation/editing forms.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Time, Candidate, Round, Type / Location, Status, Feedback, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Rounds &amp; Types, Schedule Interview
- **Forms & Inputs:** Location, Meeting Link
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/interviews`; `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/recruitment/interview-rounds`; `GET /api/v1/hr/recruitment/interview-types`; `GET /api/v1/hr/employees`; `PUT /api/v1/hr/recruitment/interviews/:param`; `POST /api/v1/hr/recruitment/interviews`; `DELETE /api/v1/hr/recruitment/interviews/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/interviews/[id]` — Interview Details
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/interviews/[id]/page.tsx` (626 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** View interview information.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Interviewer Name, Recommendation, Candidate Strengths, Candidate Weaknesses, General Comments
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/interviews/:param`; `POST /api/v1/hr/recruitment/interviews/:param/feedback`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/job-categories` — Job Categories
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-categories/page.tsx` (408 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage job categories used to classify open positions.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-categories`; `PUT /api/v1/hr/recruitment/job-categories/:param`; `POST /api/v1/hr/recruitment/job-categories`; `DELETE /api/v1/hr/recruitment/job-categories/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/job-locations` — Job Locations
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-locations/page.tsx` (751 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage job locations where positions are available.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Type) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Address, Country, State, City
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-locations`; `GET /api/v1/hr/recruitment/job-types`; `PUT /api/v1/hr/recruitment/job-locations/:param`; `POST /api/v1/hr/recruitment/job-locations`; `DELETE /api/v1/hr/recruitment/job-locations/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/job-postings` — Job Postings
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-postings/page.tsx` (419 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage job postings and open positions in your organization.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Type) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `POST /api/v1/hr/recruitment/job-postings/:param/publish`; `POST /api/v1/hr/recruitment/job-postings/:param/unpublish`; `DELETE /api/v1/hr/recruitment/job-postings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/job-postings/[id]` — [Id]
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-postings/[id]/page.tsx` (387 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** View full details, applicants, and activity for this job posting.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-postings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/recruitment/job-postings/[id]/edit` — Bold
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-postings/[id]/edit/page.tsx` (11 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/job-postings/_components/job-posting-wizard.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** HR Talent & Growth screen (Bold) that renders workspace view.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(7), Date/Range, Department
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-types`; `GET /api/v1/hr/recruitment/job-locations`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/recruitment/job-postings/:param`; `PUT /api/v1/hr/recruitment/job-postings/:param`; `POST /api/v1/hr/recruitment/job-postings`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/job-postings/new` — Bold
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-postings/new/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/job-postings/_components/job-posting-wizard.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** HR Talent & Growth screen (Bold) that renders workspace view.
- **Mobile Classification:** **4. Modal or Bottom Sheet**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(7), Date/Range, Department
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-types`; `GET /api/v1/hr/recruitment/job-locations`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/recruitment/job-postings/:param`; `PUT /api/v1/hr/recruitment/job-postings/:param`; `POST /api/v1/hr/recruitment/job-postings`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/job-types` — Manage job types such as full-time, part-time, and contract.
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/job-types/page.tsx` (28 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/_components/split-master-crud.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Use the form on the left to add one.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `PUT /api/v1/:param/:param` `[CHECK/UNMATCHED]`; `DELETE /api/v1/:param/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/locations` — Locations
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/locations/page.tsx` (21 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/recruitment/job-locations`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/recruitment/job-locations`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/recruitment/offer-templates` — Offer Templates
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/offer-templates/page.tsx` (870 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/offer-templates/_components/offer-template-form.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage reusable templates for job offer letters.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range, Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Pick Candidate, Pick Job Posting, Hiring / HR Manager
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/offer-templates`; `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/hr/employees`; `PUT /api/v1/hr/recruitment/offer-templates/:param`; `DELETE /api/v1/hr/recruitment/offer-templates/:param`; `GET /api/v1/hr/recruitment/offer-templates/:param`; `POST /api/v1/hr/recruitment/offer-templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/offer-templates/[id]` — View Offer Template
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/offer-templates/[id]/page.tsx` (153 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/offer-templates/_components/offer-template-form.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Preview the content and details of this offer template.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/offer-templates/:param`; `PUT /api/v1/hr/recruitment/offer-templates/:param`; `POST /api/v1/hr/recruitment/offer-templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/offer-templates/[id]/edit` — Edit
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/offer-templates/[id]/edit/page.tsx` (11 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/offer-templates/_components/offer-template-form.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** HR Talent & Growth screen (Edit) that supports creation/editing forms.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/offer-templates/:param`; `PUT /api/v1/hr/recruitment/offer-templates/:param`; `POST /api/v1/hr/recruitment/offer-templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/offer-templates/new` — New
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/offer-templates/new/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/offer-templates/_components/offer-template-form.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** HR Talent & Growth screen (New) that supports creation/editing forms.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1), Status
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/offer-templates/:param`; `PUT /api/v1/hr/recruitment/offer-templates/:param`; `POST /api/v1/hr/recruitment/offer-templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/offers` — Offers
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/offers/page.tsx` (917 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage job offers sent to candidates.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Date/Range, Department
- **Buttons & Actions:** Create Offer
- **Forms & Inputs:** Department, Offer Template, Benefits
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/offers`; `GET /api/v1/hr/recruitment/candidates`; `GET /api/v1/hr/recruitment/job-postings`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/employees`; `GET /api/v1/hr/recruitment/offer-templates`; `PUT /api/v1/hr/recruitment/offers/:param`; `POST /api/v1/hr/recruitment/offers`; `DELETE /api/v1/hr/recruitment/offers/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/offers/[id]` — Offer Details
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/offers/[id]/page.tsx` (183 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** View the full details and status of this job offer.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/offers/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/recruitment/onboarding` — Candidate Onboarding
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/onboarding/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/candidate-onboarding/page.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Track and manage onboarding progress for new candidates.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/candidate-onboarding`; `GET /api/v1/hr/recruitment/onboarding-checklists`; `GET /api/v1/hr/employees`; `GET /api/v1/hr/recruitment/candidates`; `POST /api/v1/hr/recruitment/candidate-onboarding`; `PUT /api/v1/hr/recruitment/candidate-onboarding/:param`; `DELETE /api/v1/hr/recruitment/candidate-onboarding/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/onboarding-checklists` — Onboarding Checklists
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/onboarding-checklists/page.tsx` (641 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Manage onboarding checklists used for new hires.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/onboarding-checklists`; `PUT /api/v1/hr/recruitment/onboarding-checklists/:param`; `POST /api/v1/hr/recruitment/onboarding-checklists`; `DELETE /api/v1/hr/recruitment/onboarding-checklists/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/pipeline` — Recruitment Kanban Pipeline
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/pipeline/page.tsx` (283 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Visual applicant stages with auditable progression, validated stage movement, and mandatory rejection reasoning.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** setRejectDialogCandidate(null)}> Cancel
- **Forms & Inputs:** Rejection Category / Reason
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/job-postings`; `PUT /api/v1/hr/recruitment/candidates/:param/stage`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/preboarding` — Pre-boarding, Candidate Portal & India KYC / BGV
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/preboarding/page.tsx` (878 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Send no-login candidate kits, run Aadhaar/PAN/Bank/UAN & BGV checks, e-sign Labour Code appointment letters, and convert to Day-1 Employees in one click.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Incoming Joiners, India e-KYC &amp; BGV Verification, Candidate Document Checklist
- **Tables / Lists & Charts:** Data Table (Check, Summary / Ref, Provider, Status, Document, Uploaded File, HR Review) · **Charts:** None
- **Filters & Search:** Dropdowns(6), Date/Range, Department
- **Buttons & Actions:** Open Marketplace, Open Portal, setCreateOpen(false)}>Cancel, createCaseMut.mutate()} >, setKycModalOpen(false)}>Cancel, runKycMut.mutate()}>
- **Forms & Inputs:** Link Accepted Offer (Optional), Candidate Full Name, Personal Email, Phone, Designation, Department, Branch / Plant, Employment Type, Joining Date, Annual CTC (INR) (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Create Candidate Pre-boarding Invite · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/preboarding/cases`; `GET /api/v1/hr/preboarding/cases/:param`; `POST /api/v1/hr/preboarding/cases`; `POST /api/v1/hr/preboarding/cases/:param/verify-kyc`; `POST /api/v1/hr/preboarding/cases/:param/order-bgv`; `POST /api/v1/hr/preboarding/cases/:param/documents/:param/review`; `POST /api/v1/hr/preboarding/cases/:param/convert-to-employee`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `preboarding-bgv` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/referrals` — Employee Referrals Program
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/referrals/page.tsx` (294 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Internal workforce candidate endorsements linked directly into the talent acquisition funnel.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Total Referrals, Under Review, In Interviews, Referral Hires, Referred Candidates
- **Tables / Lists & Charts:** Data Table (Candidate, Target Position, Referrer, Status, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** setIsSubmitOpen(false)}> Cancel, submitMutation.mutate(formData)} >
- **Forms & Inputs:** Target Job Title, Candidate Full Name, Candidate Email, Phone Number (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Submit Employee Referral · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/referrals`; `POST /api/v1/hr/recruitment/referrals`; `PUT /api/v1/hr/recruitment/referrals/:param/status`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/recruitment/rounds` — Rounds
- **Source File:** `CMS/src/app/(workspace)/hr/recruitment/rounds/page.tsx` (21 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/recruitment/interview-rounds`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/recruitment/interview-rounds`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/talent/succession-skills` — Succession Planning & Skills Matrix
- **Source File:** `CMS/src/app/(workspace)/hr/talent/succession-skills/page.tsx` (529 lines)
- **Navigation Group:** Talent & Growth → Succession & Skills (Direct Sidebar Item)
- **Purpose:** Track leadership bench strength across mission-critical roles, nominate Ready-Now successors, and close organization-wide competency gaps.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Mission-Critical Roles &amp; Nominated Successors, Employee Competency &amp; Skill Gap Register
- **Tables / Lists & Charts:** Data Table (Employee, Skill, Current / Target, Readiness) · **Charts:** None
- **Filters & Search:** Dropdowns(8), Department
- **Buttons & Actions:** setSkillOpen(true)}> Add Skill, setRoleOpen(true)}> Add Critical Role, Open Marketplace, refetch()}>Retry, setRoleOpen(false)}>Cancel, setNomRole(null)}>Cancel, setSkillOpen(false)}>Cancel, setAssessOpen(false)}>Cancel
- **Forms & Inputs:** Role Title, Department, Risk of Loss, Current Incumbent (Optional), Successor Candidate, Readiness Horizon, Development / Mentoring Plan, Skill Name, Category, Employee (+3 more)
- **Modals / Dialogs & Tabs:** **Modals:** Add Mission-Critical Role, Add Organization Competency Skill, Record Employee Skill Assessment · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/succession-skills/overview`; `POST /api/v1/hr/succession-skills/critical-roles`; `POST /api/v1/hr/succession-skills/critical-roles/:param/nominate`; `POST /api/v1/hr/succession-skills/skills`; `POST /api/v1/hr/succession-skills/assessments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `succession-skills` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training` — Employee Trainings
- **Source File:** `CMS/src/app/(workspace)/hr/training/page.tsx` (262 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Training & Development (Direct Sidebar Item)
- **Purpose:** Plan organizational learning initiatives, manage enrollments, schedule sessions, and measure completion.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Program / Course, Progress, Status) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Programs, Assign Training
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/employee-trainings`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/training/certifications` — Certification & Skills Tracking
- **Source File:** `CMS/src/app/(workspace)/hr/training/certifications/page.tsx` (705 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** Verify employee training credentials, statutory professional licenses, scorecards, and renewal timelines.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Cert ID, Employee, Course / Skill, Certified Date, Valid Until, Score, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range
- **Buttons & Actions:** Export CSV, setAddOpen(false)}> Cancel, Issue Certificate, setViewCertItem(null)}> Close Preview, setDeleteConfirmId(null)}> Cancel
- **Forms & Inputs:** Certification Date, Expiry Date, Certificate ID, Score / Grade (%)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/training/certifications:param` `[CHECK/UNMATCHED]`; `GET /api/training/courses`; `GET /api/employees`; `POST /api/training/certifications`; `DELETE /api/training/certifications/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/employee-trainings` — Employee Trainings
- **Source File:** `CMS/src/app/(workspace)/hr/training/employee-trainings/page.tsx` (1129 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** View and manage training enrollments for your employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Result) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Assign Training, Filters, openEdit(item)} >, setDeleteTarget(item)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setBulkOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Completion Date, Score (%), Feedback, Notes (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Bulk Assign Training, Delete Training Assignment · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/training/employee-trainings/:param`; `POST /api/v1/hr/training/employee-trainings`; `POST /api/v1/hr/training/employee-trainings/bulk`; `DELETE /api/v1/hr/training/employee-trainings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/employee-trainings/[id]` — Training Details
- **Source File:** `CMS/src/app/(workspace)/hr/training/employee-trainings/[id]/page.tsx` (616 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** View the details and progress of this employee training.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** setAssessmentOpen(false)}> Cancel
- **Forms & Inputs:** Feedback
- **Modals / Dialogs & Tabs:** **Modals:** Record Assessment Result · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/employee-trainings/:param`; `POST /api/v1/hr/training/employee-trainings/:param/assessments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/employee-trainings/dashboard` — Training Dashboard
- **Source File:** `CMS/src/app/(workspace)/hr/training/employee-trainings/dashboard/page.tsx` (273 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** Overview of training activity, progress, and completion stats.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** BarChart
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/employee-trainings/dashboard`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/training/programs` — Training Programs
- **Source File:** `CMS/src/app/(workspace)/hr/training/programs/page.tsx` (802 lines) · **Dependencies:** `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Training & Development (Direct Sidebar Item)
- **Purpose:** Manage training programs, materials, and enrollment settings.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Duration, Cost, Capacity, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4)
- **Buttons & Actions:** Training Types, Add Training Program, Filters, openEdit(prog)} >, setDeleteTarget(prog)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description, Cost, Prerequisites (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Delete Training Program · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/programs`; `GET /api/v1/hr/training/types`; `PUT /api/v1/hr/training/programs/:param`; `POST /api/v1/hr/training/programs`; `DELETE /api/v1/hr/training/programs/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/programs/[id]` — [Id]
- **Source File:** `CMS/src/app/(workspace)/hr/training/programs/[id]/page.tsx` (324 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** View the details, sessions, and enrollments for this training program.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** BarChart
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/programs/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/training/sessions` — Training Sessions
- **Source File:** `CMS/src/app/(workspace)/hr/training/sessions/page.tsx` (961 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Direct Sidebar Item)
- **Purpose:** Manage scheduled training sessions for your employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Program, Location, Trainers, Attendance) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Add Session, Filters, openEdit(session)} >, setDeleteTarget(session)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Session Name, Notes (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Delete Training Session · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/training/sessions/:param`; `POST /api/v1/hr/training/sessions`; `DELETE /api/v1/hr/training/sessions/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/sessions/[id]` — [Id]
- **Source File:** `CMS/src/app/(workspace)/hr/training/sessions/[id]/page.tsx` (539 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** View the details, attendees, and materials for this training session.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Notes) · **Charts:** None
- **Filters & Search:** Dropdowns(2), Date/Range
- **Buttons & Actions:** Manage Attendance, setManageOpen(false)}> Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Manage Session Attendance · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/sessions/:param`; `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/training/sessions/:param/attendance`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/trainings` — Employee Trainings
- **Source File:** `CMS/src/app/(workspace)/hr/training/trainings/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/training/employee-trainings/page.tsx`, `components/hr/lifecycle-document-field.tsx`
- **Navigation Group:** Talent & Growth → Training & Development (Direct Sidebar Item)
- **Purpose:** View and manage training enrollments for your employees.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Employee, Result) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(6), Date/Range
- **Buttons & Actions:** Assign Training, Filters, openEdit(item)} >, setDeleteTarget(item)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setBulkOpen(false)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Completion Date, Score (%), Feedback, Notes (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Bulk Assign Training, Delete Training Assignment · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/training/employee-trainings/:param`; `POST /api/v1/hr/training/employee-trainings`; `POST /api/v1/hr/training/employee-trainings/bulk`; `DELETE /api/v1/hr/training/employee-trainings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/training/types` — Training Types
- **Source File:** `CMS/src/app/(workspace)/hr/training/types/page.tsx` (776 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Direct Sidebar Item)
- **Purpose:** Manage training types used to categorize training programs.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Departments) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(4), Department
- **Buttons & Actions:** Add Training Type, Filters, setViewItem(item)} >, openEdit(item)} >, openAssign(item)} >, setDeleteTarget(item)} >, = totalPages} onClick= > Next », setFormOpen(false)}> Cancel, setAssignItem(null)}> Cancel, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Assign Departments, Delete Training Type · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/training/types`; `GET /api/v1/hr/organization/branches?limit` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments?limit` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/training/types/:param`; `POST /api/v1/hr/training/types`; `PATCH /api/v1/hr/training/types/:param/departments`; `DELETE /api/v1/hr/training/types/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/workforce-planning` — Workforce Planning & Position Management
- **Source File:** `CMS/src/app/(workspace)/hr/workforce-planning/page.tsx` (315 lines)
- **Navigation Group:** Talent & Growth → Workforce Planning (Direct Sidebar Item)
- **Purpose:** Govern sanctioned headcount budgets per department and branch, approve manpower requisitions, and auto-create live ATS Job Postings.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Sanctioned Position Master &amp; Vacancy Tracker, Manpower Requisitions
- **Tables / Lists & Charts:** Data Table (Position, Dept / Branch, Filled / Sanctioned, Budget / Seat, Total Pool, Requisition, Type, Openings &amp; CTC (+2 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(4), Department
- **Buttons & Actions:** setReqOpen(true)}> Raise Requisition, setPosOpen(true)}> Add Sanctioned Position, Open Marketplace, approveReqMut.mutate( )}>Reject, View in ATS, setPosOpen(false)}>Cancel, createPosMut.mutate()}>Save Position, setReqOpen(false)}>Cancel, createReqMut.mutate()}>Submit Requisition
- **Forms & Inputs:** Sanctioned, Filled, CTC / Seat
- **Modals / Dialogs & Tabs:** **Modals:** Add Sanctioned Position, Raise Manpower Requisition · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/workforce-planning/overview`; `POST /api/v1/hr/workforce-planning/positions`; `POST /api/v1/hr/workforce-planning/requisitions`; `POST /api/v1/hr/workforce-planning/requisitions/:param/approve`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `workforce-planning` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: Workforce Management (47 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 163 | `/hr/attendance` | Attendance | Attendance | 2. Mobile Simplified Screen | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 164 | `/hr/attendance/daily-reports` | Daily Attendance Reports | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 1 | Spinner/Loading / Animated <EmptyState> / Minimal |
| 165 | `/hr/attendance/devices` | Biometric Devices & Hardware | Attendance | 6. Desktop-only Configuration | HR/Admin RBAC | 3 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 166 | `/hr/attendance/kiosk` | Shop-Floor Shared Kiosk Mode | Attendance | 6. Desktop-only Configuration | addon:`smart-attendance` | 2 | Spinner/Loading / Inline empty check / Toast error |
| 167 | `/hr/attendance/live` | Realtime Attendance Board | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 168 | `/hr/attendance/overtime` | Overtime Approvals | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 169 | `/hr/attendance/policies` | Attendance Policies | Attendance | 6. Desktop-only Configuration | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 170 | `/hr/attendance/records` | Attendance Records | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 9 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 171 | `/hr/attendance/regularizations` | Attendance Regularizations | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 172 | `/hr/attendance/shift-swaps` | Shift Swap Requests | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 173 | `/hr/attendance/shifts` | Shift Schedule & Templates | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 10 | Skeleton / Inline empty check / Toast error |
| 174 | `/hr/attendance/smart` | Smart Attendance Command Center | Attendance | 8. Add-on Restricted | addon:`smart-attendance` | 5 | Spinner/Loading / Inline empty check / Toast error |
| 175 | `/hr/attendance/timesheet` | Timesheet | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 176 | `/hr/attendance/timesheets` | Timesheet | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 177 | `/hr/attendance/wfh` | Work From Home Management | Attendance | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 178 | `/hr/employees` | Employees Directory | Employees | 1. Mobile Full Screen | perm:`hr.employees.view` | 8 | Skeleton / Inline empty check / Error UI + Toast |
| 179 | `/hr/employees/[id]` | No Corporate Awards Conferred | Employees | 2. Mobile Simplified Screen | perm:`hr.employees.view` | 9 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 180 | `/hr/employees/[id]/edit` | Edit Employee | Employees | 2. Mobile Simplified Screen | perm:`hr.employees.view` | 15 | Spinner/Loading / Inline empty check / Error UI + Toast |
| 181 | `/hr/employees/exits` | Exits | Employees | 9. Route Alias or Redirect | perm:`hr.employees.view` | 0 | Spinner/Loading / None / Minimal |
| 182 | `/hr/employees/import` | Bulk Employee Import & Column Mapper | Employees | 6. Desktop-only Configuration | perm:`hr.employees.view` | 2 | Spinner/Loading / Inline empty check / Toast error |
| 183 | `/hr/employees/new` | Create Employee | Employees | 4. Modal or Bottom Sheet | perm:`hr.employees.view` | 9 | Spinner/Loading / Inline empty check / Error UI + Toast |
| 184 | `/hr/employees/onboarding` | Onboarding | Employees | 9. Route Alias or Redirect | perm:`hr.employees.view` | 0 | Spinner/Loading / None / Minimal |
| 185 | `/hr/employees/transfers` | Transfers | Employees | 9. Route Alias or Redirect | perm:`hr.employees.view` | 0 | Spinner/Loading / None / Minimal |
| 186 | `/hr/leave` | Leave Applications | Leave Management | 2. Mobile Simplified Screen | HR/Admin RBAC | 3 | Skeleton / Inline empty check / Minimal |
| 187 | `/hr/leave/applications` | Leave Applications | Leave Management | 5. Nested Tab or Subview | HR/Admin RBAC | 9 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 188 | `/hr/leave/balances` | Leave Balances | Leave Management | 5. Nested Tab or Subview | HR/Admin RBAC | 4 | Skeleton / Animated <EmptyState> / Toast error |
| 189 | `/hr/leave/calendar` | Calendar | Leave Management | 9. Route Alias or Redirect | HR/Admin RBAC | 0 | None/Static / None / Minimal |
| 190 | `/hr/leave/encashment-compoff` | Leave Encashment &amp; Comp-Off | Leave Management | 5. Nested Tab or Subview | HR/Admin RBAC | 18 | Skeleton / Animated <EmptyState> / Toast error |
| 191 | `/hr/leave/policies` | Leave Policies | Leave Management | 6. Desktop-only Configuration | HR/Admin RBAC | 7 | Spinner/Loading / Inline empty check / Toast error |
| 192 | `/hr/leave/types` | Leave Types | Leave Management | 6. Desktop-only Configuration | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 193 | `/hr/organization` | Organization Tree | Organization Structure | 2. Mobile Simplified Screen | HR/Admin RBAC | 8 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 194 | `/hr/organization/announcements` | Events & Announcements | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 9 | Skeleton / Animated <EmptyState> / Toast error |
| 195 | `/hr/organization/award-types` | Award Types | Organization Structure | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 196 | `/hr/organization/branches` | Branches | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / Animated <EmptyState> / Error UI + Toast |
| 197 | `/hr/organization/career-page-seo` | Career Page SEO | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 2 | Spinner/Loading / None / Toast error |
| 198 | `/hr/organization/certificate-branding` | Certificate Branding & Signatory Studio | Organization Structure | 8. Add-on Restricted | addon:`certificate-studio` | 8 | Spinner/Loading / Inline empty check / Toast error |
| 199 | `/hr/organization/certificate-designer/[templateId]` | Undo (Ctrl+Z) | Organization Structure | 8. Add-on Restricted | addon:`certificate-studio` | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 200 | `/hr/organization/certificate-templates` | Enterprise Certificate Template Library | Organization Structure | 8. Add-on Restricted | addon:`certificate-studio` | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 201 | `/hr/organization/departments` | Departments | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / Animated <EmptyState> / Error UI + Toast |
| 202 | `/hr/organization/designations` | Designations | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / Animated <EmptyState> / Error UI + Toast |
| 203 | `/hr/organization/document-types` | Document Types | Organization Structure | 6. Desktop-only Configuration | HR/Admin RBAC | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 204 | `/hr/organization/holidays` | Holidays | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 3 | Spinner/Loading / Inline empty check / Error UI + Toast |
| 205 | `/hr/organization/manager-changes` | Reporting Manager Change Requests | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Toast error |
| 206 | `/hr/organization/structure` | Organization Tree | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 8 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 207 | `/hr/organization/suggestions` | Organization Suggestion Box & Idea Hub | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 208 | `/hr/organization/tree` | Organization Tree | Organization Structure | 5. Nested Tab or Subview | HR/Admin RBAC | 8 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 209 | `/hr/plant-operations` | Plant Operations — Visitor Gate, Canteen & Uniform / PPE | Plant Operations | 2. Mobile Simplified Screen | HR/Admin RBAC | 5 | Spinner/Loading / Inline empty check / Minimal |

#### `/hr/attendance` — Attendance
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/page.tsx` (8 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** HR Workforce Management screen (Attendance) that renders workspace view.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/attendance/daily-reports` — Daily Attendance Reports
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/daily-reports/page.tsx` (426 lines)
- **Navigation Group:** Workforce Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Cross-departmental daily operational status, employee attendance records, and task execution progress.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Daily Attendance Trends, Daily Attendance Log
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range, Status
- **Buttons & Actions:** Export CSV
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/attendance/daily-report`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Minimal | Success: Toast

#### `/hr/attendance/devices` — Biometric Devices & Hardware
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/devices/page.tsx` (286 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Monitor physical biometric attendance terminals, network health, and sync logs.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Terminal Network Registry
- **Tables / Lists & Charts:** Data Table (Device, Type / Model, Location, IP & Port, Serial No., Status, Last Sync, Actions) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** setModalOpen(true)}> Add Terminal, refetch()} disabled= > Refresh, setModalOpen(false)}> Cancel
- **Forms & Inputs:** Device Name, Model, Serial Number, IP Address, Port, Physical Location
- **Modals / Dialogs & Tabs:** **Modals:** Register Biometric Terminal · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/attendance/devices`; `POST /api/v1/hr/attendance/devices`; `POST /api/v1/hr/attendance/devices/:param/sync`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/kiosk` — Shop-Floor Shared Kiosk Mode
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/kiosk/page.tsx` (469 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Shared tablet check-in/out station for factory gates, plants, and multi-shift sites with live selfie capture and offline buffer sync.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Live Selfie Camera, Terminal &amp; Employee Punch
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** Command Center, Open Marketplace, refetch()}>Retry, Register Kiosk, Stop Webcam, Enable Webcam, Capture Selfie
- **Forms & Inputs:** Active Terminal, Kiosk Unlock PIN, Employee Code / Quick Select
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/smart-attendance/overview`; `POST /api/v1/hr/smart-attendance/kiosks/:param/punch`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `smart-attendance` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/live` — Realtime Attendance Board
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/live/page.tsx` (229 lines)
- **Navigation Group:** Workforce Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Live streaming attendance activity, active punch counters, and today
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Total Workforce, Checked In, Checked Out, Late Arrivals, On Leave, Not Yet In, Today's Punch Stream
- **Tables / Lists & Charts:** Data Table (Employee, Department, Check-In, Check-Out, Worked Hours, Current Status, Source & Location) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** refetch()} className="gap-2"> Refresh
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `POST /api/v1/figma-suite/attendance/remind-missing`; `GET /api/v1/hr/attendance/live`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/attendance/overtime` — Overtime Approvals
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/overtime/page.tsx` (205 lines)
- **Navigation Group:** Workforce Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Verify employee overtime requests and generate verified source records for future payroll.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Overtime Requests Queue
- **Tables / Lists & Charts:** Data Table (Employee, Overtime Date, Hours, Type, Reason, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Status
- **Buttons & Actions:** refetch()} disabled= > Refresh, actionMutation.mutate( )} > Approve, actionMutation.mutate( )} > Reject
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/attendance/overtime`; `POST /api/v1/hr/attendance/overtime/:param/action`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/policies` — Attendance Policies
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/policies/page.tsx` (860 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Manage attendance rules and policies for your organization.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Add Attendance Policy, setViewPolicy(policy)} >, openEdit(policy)} >, setDeleteTarget(policy)} >, setPage(page - 1)} > &laquo; Previous, = totalPages} onClick= > Next &raquo;, setFormOpen(false)}> Cancel, Save, setViewPolicy(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Attendance Policy · **Tabs:** None
- **API Endpoints:** `GET /api/v1/v1/hr/attendance/policies`; `GET /api/v1/figma-suite/attendance/locations`; `PUT /api/v1/figma-suite/attendance/locations/:param`; `PUT /api/v1/v1/hr/attendance/policies/:param`; `POST /api/v1/v1/hr/attendance/policies`; `PATCH /api/v1/v1/hr/attendance/policies/:param/status`; `DELETE /api/v1/v1/hr/attendance/policies/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/records` — Attendance Records
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/records/page.tsx` (1995 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** View and manage monthly attendance records
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7), Date/Range, Department
- **Buttons & Actions:** Clear Selection, setDayDetailModalOpen(false)} > Close, Adjust Record, setAdjustModalOpen(false)} > Cancel, Select All, setBulkModalOpen(false)} > Cancel, setLockModalOpen(false)}> Cancel, setExportModalOpen(false)}> Close
- **Forms & Inputs:** Check-In, Check-Out, Hours, Break Duration (Mins), Common Check-In, Common Check-Out, Search Employee, Department
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/attendance/month-lock?year&month`; `GET /api/v1/hr/attendance/matrix?year&month&employeeId&departmentId&search`; `GET /api/v1/hr/employees?limit`; `GET /api/v1/hr/attendance/departments`; `GET /api/v1/hr/attendance/settings/sandwich-policy`; `PATCH /api/v1/hr/attendance/settings/sandwich-policy`; `POST /api/v1/hr/attendance/records`; `POST /api/v1/hr/attendance/records/bulk`; `POST /api/v1/hr/attendance/month-lock`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/regularizations` — Attendance Regularizations
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/regularizations/page.tsx` (850 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Review and manage attendance regularization requests.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range, Status
- **Buttons & Actions:** Add Request, Filters, actionMutation.mutate( )} >, setViewItem(item)} >, openEditModal(item)} >, setDeleteTarget(item)} >, setFormModalOpen(false)}> Cancel, Save, setViewItem(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Regularization Request Details, Delete Regularization Request · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees`; `GET /api/v1/v1/hr/attendance/regularizations`; `GET /api/v1/v1/hr/attendance/records`; `PUT /api/v1/v1/hr/attendance/regularizations/:param`; `POST /api/v1/v1/hr/attendance/regularizations`; `POST /api/v1/v1/hr/attendance/regularizations/:param/action`; `DELETE /api/v1/v1/hr/attendance/regularizations/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/shift-swaps` — Shift Swap Requests
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/shift-swaps/page.tsx` (510 lines)
- **Navigation Group:** Workforce Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Monitor organization-wide shift swaps, peer colleague acceptances, and manager authorizations.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Emp ID, Requester, Substitute Colleague, Target Shift Date, Reason / Note, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range, Status
- **Buttons & Actions:** Shift Schedule, setIsAddModalOpen(false)}> Cancel, Submit Swap Request
- **Forms & Inputs:** Requesting Employee
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/shifts/swaps`; `GET /api/v1/employees?limit`; `POST /api/v1/shifts/swaps`; `PUT /api/v1/shifts/swaps/:param/manager-action`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/shifts` — Shift Schedule & Templates
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/shifts/page.tsx` (869 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`, `components/humanizen/hz-shift-planner.tsx`
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Define shift timings, break windows, grace periods, night schedules, and manage swap requests.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Hours) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range, Status
- **Buttons & Actions:** Add Shift, Filters, setViewShift(shift)} >, openEdit(shift)} >, setDeleteTarget(shift)} >, setPage(page - 1)} > &laquo; Previous, = totalPages} onClick= > Next &raquo;, setFormOpen(false)}> Cancel, Save, setViewShift(null)}> Close (+2 more)
- **Forms & Inputs:** Description, Break Start Time, Break End Time
- **Modals / Dialogs & Tabs:** **Modals:** Delete Shift, Assign Employee to Open Shift · **Tabs:** None
- **API Endpoints:** `GET /api/v1/v1/hr/attendance/shifts`; `PUT /api/v1/v1/hr/attendance/shifts/:param`; `POST /api/v1/v1/hr/attendance/shifts`; `PATCH /api/v1/v1/hr/attendance/shifts/:param/status`; `DELETE /api/v1/v1/hr/attendance/shifts/:param`; `GET /api/v1/hr/employees`; `GET /api/v1/shifts/roster`; `POST /api/v1/shifts/roster/assign`; `POST /api/v1/shifts/roster/bulk-assign`; `POST /api/v1/figma-suite/shifts/templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/smart` — Smart Attendance Command Center
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/smart/page.tsx` (670 lines)
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Monitor selfie face-match check-ins, branch geofence compliance, field-force GPS visits, and shared shop-floor kiosk terminals.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Field Force Customer / Site Visit Logs, Shop-Floor &amp; Gate Kiosk Terminals, Enrolled Employee Face Profiles
- **Tables / Lists & Charts:** Data Table (Employee, Punch &amp; Mode, Geofence, Face Match, Status, Action, Client / Site, Check-In / Out (+1 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** Launch Kiosk Mode, setEnrollOpen(true)}> Enroll Face, setKioskOpen(true)}> Add Kiosk Terminal, Open Marketplace, refetch()}>Retry, setKioskOpen(false)}>Cancel, setEnrollOpen(false)}>Cancel
- **Forms & Inputs:** Terminal Name, Unique Kiosk Code, Assigned Branch, Unlock PIN (4–6 digits), Physical Location Label, Employee
- **Modals / Dialogs & Tabs:** **Modals:** Register Shop-Floor Kiosk Terminal, Enroll Employee Reference Face Profile · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/smart-attendance/overview`; `POST /api/v1/hr/smart-attendance/punches/:param/review`; `POST /api/v1/hr/smart-attendance/kiosks`; `PATCH /api/v1/hr/smart-attendance/kiosks/:param`; `POST /api/v1/hr/smart-attendance/employees/:param/enroll-face`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `smart-attendance` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/timesheet` — Timesheet
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/timesheet/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/attendance/timesheets/page.tsx`
- **Navigation Group:** Workforce Management → Attendance (Direct Sidebar Item)
- **Purpose:** Track and manage time sheets and work hours.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range, Status
- **Buttons & Actions:** Filters, setFormModalOpen(false)}> Cancel, Save, setViewEntry(entry)} >, openEditModal(entry)} >, setDeleteTarget(entry)} >, setViewEntry(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Project
- **Modals / Dialogs & Tabs:** **Modals:** Timesheet Entry Details, Delete Timesheet Entry · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees`; `GET /api/v1/v1/hr/attendance/timesheets`; `PUT /api/v1/v1/hr/attendance/timesheets/:param`; `POST /api/v1/v1/hr/attendance/timesheets`; `POST /api/v1/v1/hr/attendance/timesheets/:param/action`; `DELETE /api/v1/v1/hr/attendance/timesheets/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/timesheets` — Timesheet
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/timesheets/page.tsx` (908 lines)
- **Navigation Group:** Workforce Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Track and manage time sheets and work hours.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range, Status
- **Buttons & Actions:** Filters, setFormModalOpen(false)}> Cancel, Save, setViewEntry(entry)} >, openEditModal(entry)} >, setDeleteTarget(entry)} >, setViewEntry(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Project
- **Modals / Dialogs & Tabs:** **Modals:** Timesheet Entry Details, Delete Timesheet Entry · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees`; `GET /api/v1/v1/hr/attendance/timesheets`; `PUT /api/v1/v1/hr/attendance/timesheets/:param`; `POST /api/v1/v1/hr/attendance/timesheets`; `POST /api/v1/v1/hr/attendance/timesheets/:param/action`; `DELETE /api/v1/v1/hr/attendance/timesheets/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/attendance/wfh` — Work From Home Management
- **Source File:** `CMS/src/app/(workspace)/hr/attendance/wfh/page.tsx` (579 lines)
- **Navigation Group:** Workforce Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Review, authorize, and track remote work schedules, employee locations, and attendance adjustments.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Emp ID, Employee, Department, Date Range, Duration, Reason, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range, Status
- **Buttons & Actions:** Live Attendance, setAddOpen(false)}> Cancel, Submit Request, setReviewOpen(false)}> Cancel
- **Forms & Inputs:** Action / Status, Supervisor Remarks
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/wfh`; `GET /api/v1/employees?limit`; `POST /api/v1/wfh`; `PUT /api/v1/wfh/:param/review`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/employees` — Employees Directory
- **Source File:** `CMS/src/app/(workspace)/hr/employees/page.tsx` (1672 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workforce Management → Employees (Direct Sidebar Item)
- **Purpose:** Search, filter, import, export, and manage employee records across all branches and departments.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee ID, Department, Designation, Type, Branch, Status, Joined, Login (+1 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Department
- **Buttons & Actions:** Reset, View, Clear, Deactivate Selected, Reset Filters, handleOpenPasswordModal(emp)} >, setDeleteTargetEmployee(emp)} >, Cancel
- **Forms & Inputs:** Employee Type (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Deactivate Selected Employees · **Tabs:** None
- **API Endpoints:** `POST /api/v1/hr/employees/:param/password`; `POST /api/v1/hr/employees/:param/toggle-account-status`; `DELETE /api/v1/employees/:param`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/employees/bulk-status`; `POST /api/v1/hr/employees/bulk-delete`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/employees/[id]` — No Corporate Awards Conferred
- **Source File:** `CMS/src/app/(workspace)/hr/employees/[id]/page.tsx` (2726 lines)
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** View detailed information and activity for employee.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Date, Check-In, Check-Out, Total Hours, Status, Notes) · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** refetch()}> Retry, Back to Employees, Edit Employee, Download, setDocToDelete(doc)} >, setSelectedLetter(null)}> Close, Download Document, setSelectedDoc(null)}> Close, Confer Award, Confirm Rejection (+1 more)
- **Forms & Inputs:** Award Type, Conferred Date, Recognition Citation / Reason, Presented By, Reward Amount, Rejection Reason / Required Correction, Audit Reason (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Reveal Sensitive Compensation · **Tabs:** Basic Info, Employment, Contact, Banking, Certifications, Documents Vault, Lifecycle, Attendance
- **API Endpoints:** `POST /api/v1/figma-suite/employees/:param/reveal-salary`; `GET /api/v1/hr/organization/award-types?status&limit` `[CHECK/UNMATCHED]`; `POST /api/awards`; `DELETE /api/awards/:param`; `GET /api/v1/hr/employees/:param`; `PUT /api/v1/documents/:param/verify`; `POST /api/documents/:param/reject`; `DELETE /api/v1/documents/:param`; `POST /api/awards/:param/certificate/generate`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/employees/[id]/edit` — Edit Employee
- **Source File:** `CMS/src/app/(workspace)/hr/employees/[id]/edit/page.tsx` (2245 lines) · **Dependencies:** `components/files/file-picker.tsx`
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** Are you sure you want to permanently delete this document from the employee vault? This action cannot be undone.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(16), Date/Range, Department
- **Buttons & Actions:** Back to Employees, Back, updateField("avatarUrl", "")} > Remove, View, Next, setIsAddDocOpen(false)} > Cancel, Browse Files, setOpen(false)}> Cancel
- **Forms & Inputs:** Interactive inputs (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Add Employee Document · **Tabs:** Upload New, From File Manager
- **API Endpoints:** `GET /api/v1/hr/employees/:param`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/employees`; `GET /api/v1/hr/attendance/shifts`; `GET /api/v1/hr/attendance/policies`; `GET /api/v1/documents`; `POST /api/v1/v1/media/upload`; `PUT /api/v1/hr/employees/:param`; `POST /api/v1/documents`; `DELETE /api/v1/documents/:param`; `GET /api/v1/files/picker/selectable`; `POST /api/v1/files/system-folders/ensure`; `POST /api/v1/files/links`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/employees/exits` — Exits
- **Source File:** `CMS/src/app/(workspace)/hr/employees/exits/page.tsx` (21 lines)
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/lifecycle/terminations`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/lifecycle/terminations`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/employees/import` — Bulk Employee Import & Column Mapper
- **Source File:** `CMS/src/app/(workspace)/hr/employees/import/page.tsx` (346 lines)
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** Upload any CSV format, map spreadsheet headers to HR fields, fix row errors inline, and validate via dry-run.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** 3. Validation Report & Inline Error Review
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** Back to Directory, Load Sample CSV
- **Forms & Inputs:** Interactive inputs (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `POST /api/v1/figma-suite/employees/import-mapped/dry-run`; `POST /api/v1/hr/employees/import/commit`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/hr/employees/new` — Create Employee
- **Source File:** `CMS/src/app/(workspace)/hr/employees/new/page.tsx` (1850 lines)
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** Add a new employee to your organization.
- **Mobile Classification:** **4. Modal or Bottom Sheet**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(15), Date/Range, Department
- **Buttons & Actions:** Add More Document, Previous, Next, Create Employee
- **Forms & Inputs:** Profile Image, Branch, Department, Designation, Reporting Manager, Employment Type, Employment Status, Workspace Role, Work Shift, Attendance Policy (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/employees/system-id/preview`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/employees`; `GET /api/v1/v1/hr/attendance/shifts`; `GET /api/v1/v1/hr/attendance/policies`; `GET /api/v1/hr/organization/document-types` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/employees`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast

#### `/hr/employees/onboarding` — Onboarding
- **Source File:** `CMS/src/app/(workspace)/hr/employees/onboarding/page.tsx` (21 lines)
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/recruitment/onboarding`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/recruitment/onboarding`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/employees/transfers` — Transfers
- **Source File:** `CMS/src/app/(workspace)/hr/employees/transfers/page.tsx` (21 lines)
- **Navigation Group:** Workforce Management → Employees (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/lifecycle/transfers`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/lifecycle/transfers`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `hr.employees.view`
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/leave` — Leave Applications
- **Source File:** `CMS/src/app/(workspace)/hr/leave/page.tsx` (429 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workforce Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Oversee company-wide leave requests, team absence schedules, leave types, and accrual policies.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Leave Type, Dates, Duration, Status, Action) · **Charts:** PieChart
- **Filters & Search:** Search, Date/Range, Status
- **Buttons & Actions:** Leave Balances, Open Leave Applications, Inspect, Manage Leave Types, Configure Policies
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/applications`; `GET /api/v1/hr/leave/types`; `GET /api/v1/hr/leave/policies`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/hr/leave/applications` — Leave Applications
- **Source File:** `CMS/src/app/(workspace)/hr/leave/applications/page.tsx` (1761 lines)
- **Navigation Group:** Workforce Management → Leave Management (Direct Sidebar Item)
- **Purpose:** View and manage leave applications.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Leave Type, Dates, Days, Status, Reviewer) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range, Status
- **Buttons & Actions:** setFormModalOpen(false)} > Cancel, setDetailsModalOpen(false)} > Close
- **Forms & Inputs:** Employee, Leave Type, Start Date, End Date, Leave Duration / Mode, Permission From, Permission To, Unpaid Leave (Loss of Pay), Reason, Supporting Attachment (Optional) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/applications/matrix`; `GET /api/v1/hr/leave/applications`; `GET /api/v1/hr/leave/applications/:param`; `POST /api/v1/hr/leave/applications/dry-run`; `PUT /api/v1/hr/leave/applications/:param`; `POST /api/v1/hr/leave/applications`; `POST /api/v1/hr/leave/applications/:param/action` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/leave/applications/:param/cancel`; `POST /api/v1/hr/leave/applications/:param/reverse`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/leave/balances` — Leave Balances
- **Source File:** `CMS/src/app/(workspace)/hr/leave/balances/page.tsx` (823 lines)
- **Navigation Group:** Workforce Management → Leave Management (Direct Sidebar Item)
- **Purpose:** View employee leave quotas, synchronize annual entitlements, and record audited ledger adjustments.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Effective Date, Operation, Leave Type, Days, Balance, Actor, Reason / Reference) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(6)
- **Buttons & Actions:** setLedgerModalEmployee(null)} > Close, setAdjustModalOpen(false)} > Cancel
- **Forms & Inputs:** Employee, Leave Type, Adjustment Operation, Days, Mandatory Reason / Audit Note
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/balances`; `GET /api/v1/hr/leave/balances/:param/ledger`; `POST /api/v1/hr/leave/balances/sync`; `POST /api/v1/hr/leave/balances/adjust`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/leave/calendar` — Calendar
- **Source File:** `CMS/src/app/(workspace)/hr/leave/calendar/page.tsx` (35 lines)
- **Navigation Group:** Workforce Management → Leave Management (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/hr/calendar`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/hr/calendar`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/hr/leave/encashment-compoff` — Leave Encashment &amp; Comp-Off
- **Source File:** `CMS/src/app/(workspace)/hr/leave/encashment-compoff/page.tsx` (4296 lines)
- **Navigation Group:** Workforce Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Manage policy-driven leave encashments, payroll payout processing, compensatory-off earn requests, and FIFO ledger utilization.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Request, Employee, Leave Type, Days &amp; Balance, Encashment Payout, Payroll &amp; Status, Actions, Request &amp; Work Date (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(28), Date/Range, Status, Department
- **Buttons & Actions:** Refresh, Add Comp-Off Request, Add Encashment Request, Reset, setEncashModalOpen(false)} > Cancel, setCompOffModalOpen(false)} > Cancel, setWorkflowModal((p) => ( ))} > Close, setEncashConfigModalOpen(false)} > Cancel, setCompOffConfigModalOpen(false)} > Cancel
- **Forms & Inputs:** Employee, Effective Date, Eligible Leave Type, Requested Days, Request Reason, Worked Date, Work Category, Worked Hours (Optional Override), Requested Days (Optional), Work Justification / Reason (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/encashment-compoff/metadata` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/summary` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/encashments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/comp-offs` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/transactions` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/configs/encashment` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/configs/comp-off` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/encashments/eligible-types` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/leave/encashment-compoff/encashments/calculate-preview` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/leave/encashment-compoff/comp-offs/verify-eligibility` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/leave/encashment-compoff/transactions/:param` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/leave/encashment-compoff/encashments/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/leave/encashment-compoff/encashments` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/leave/encashment-compoff/comp-offs/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/leave/encashment-compoff/comp-offs` `[CHECK/UNMATCHED]`; `POST /api/v1/:param/decide` `[CHECK/UNMATCHED]`; `POST /api/v1/:param/cancel` `[CHECK/UNMATCHED]`; `POST /api/v1/:param/process-payroll` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/leave/policies` — Leave Policies
- **Source File:** `CMS/src/app/(workspace)/hr/leave/policies/page.tsx` (1381 lines)
- **Navigation Group:** Workforce Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Configure organization leave rules, eligibility, duration limits, notice periods, and carry-forward caps.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range, Status
- **Buttons & Actions:** Add Leave Policy, setModalOpen(false)}> Cancel, setViewModalPolicy(null)}> Close
- **Forms & Inputs:** Policy Name, Policy Code, Description, Leave Type, Accrual Frequency, Carry Forward, Min Days / App, Max Days / App, Notice (Days), Effective From (+4 more)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/policies`; `GET /api/v1/hr/leave/types`; `GET /api/v1/me/leave/catalog`; `PUT /api/v1/hr/leave/policies/:param`; `POST /api/v1/hr/leave/policies`; `PATCH /api/v1/hr/leave/policies/:param/status`; `DELETE /api/v1/hr/leave/policies/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/hr/leave/types` — Leave Types
- **Source File:** `CMS/src/app/(workspace)/hr/leave/types/page.tsx` (939 lines)
- **Navigation Group:** Workforce Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Manage leave categories, annual entitlements, paid status, half-day rules, and lifecycle state.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Status
- **Buttons & Actions:** Cancel Edit, setDeleteTarget(null)} > Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/types`; `GET /api/v1/hr/leave/types/:param/dependencies`; `PUT /api/v1/hr/leave/types/:param`; `POST /api/v1/hr/leave/types`; `PATCH /api/v1/hr/leave/types/:param/status`; `DELETE /api/v1/hr/leave/types/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization` — Organization Tree
- **Source File:** `CMS/src/app/(workspace)/hr/organization/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/hr/organization/structure/page.tsx`, `components/organization/interactive-org-tree.tsx`
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Explore your organization
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Status, Department
- **Buttons & Actions:** Refresh, Fit, Expand All, Collapse All
- **Forms & Inputs:** Department, Designation, Branch, Status
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/tree/summary`; `GET /api/v1/hr/organization/tree/employees`; `GET /api/v1/hr/organization/tree/departments`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/tree/employee/:param`; `GET /api/v1/hr/organization/tree/employee/:param/manager-history`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/organization/announcements` — Events & Announcements
- **Source File:** `CMS/src/app/(workspace)/hr/organization/announcements/page.tsx` (950 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Broadcast company news, policy updates, and targeted branch or department notices.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Category, Audience, Attachments) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(4), Date/Range, Department
- **Buttons & Actions:** New Announcement, Filters, openEdit(ann)} >, setAnalyticsTarget(ann)} >, setDeleteTarget(ann)} >, setIsDialogOpen(false)}> Cancel, setViewTarget(null)}> Close, setAnalyticsTarget(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Title, Category, Priority, Start Date, End Date, Announcement Message
- **Modals / Dialogs & Tabs:** **Modals:** Announcement Responses, Delete Announcement · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/me/organization/announcements`; `GET /api/v1/hr/organization/announcements` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/announcements/:param/analytics` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/organization/announcements/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/announcements` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/announcements/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/announcements/:param/acknowledge` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/award-types` — Award Types
- **Source File:** `CMS/src/app/(workspace)/hr/organization/award-types/page.tsx` (491 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage award types used for employee recognition.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Cancel, Search, startEdit(item)} >, setDeleteTarget(item)} >, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Award Type · **Tabs:** None
- **API Endpoints:** `PUT /api/v1/hr/organization/award-types/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/award-types` `[CHECK/UNMATCHED]`; `PATCH /api/v1/hr/organization/award-types/:param/status` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/award-types/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/branches` — Branches
- **Source File:** `CMS/src/app/(workspace)/hr/organization/branches/page.tsx` (645 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage your company branches and locations.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Contact, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1)
- **Buttons & Actions:** Add Branch, setViewTarget(branch)} >, openEdit(branch)} >, setDeleteConfirmTarget(branch)} >, setPage(page - 1)} > &laquo; Previous, setPage(num)} >, = totalPages} onClick= > Next &raquo;, setViewTarget(null)}> Close, setIsDialogOpen(false)}> Cancel, setStatusConfirmTarget(null)}> Cancel (+1 more)
- **Forms & Inputs:** Branch Name, Branch Code, Email, Contact Phone, Address
- **Modals / Dialogs & Tabs:** **Modals:** Delete Branch · **Tabs:** None
- **API Endpoints:** `PATCH /api/v1/hr/organization/branches/:param/status` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/branches/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/organization/career-page-seo` — Career Page SEO
- **Source File:** `CMS/src/app/(workspace)/hr/organization/career-page-seo/page.tsx` (398 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Configure SEO settings and meta tags for your public career portal.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Open Public Career Page
- **Forms & Inputs:** Meta Social Image (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/career-seo`; `PUT /api/v1/hr/organization/career-seo`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/certificate-branding` — Certificate Branding & Signatory Studio
- **Source File:** `CMS/src/app/(workspace)/hr/organization/certificate-branding/page.tsx` (765 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Enterprise unified storage layer for logos, official seals, watermarks, background artwork, and authorized signatories.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** setIsUploadModalOpen(false)}> Cancel, setIsReplaceModalOpen(false)}> Cancel, setPreviewModalAsset(null)}> Close, setIsSignatoryModalOpen(false)}> Cancel
- **Forms & Inputs:** Asset Type, Asset Display Name, Asset File (PNG, JPEG, WEBP, SVG, max 5MB), Select New File, Full Name, Designation / Official Title, Department (Optional), Signatory Authority Type, Transparent PNG Digital Signature (Max 2MB) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Upload Branding Asset, Replace Branding Asset, Add Authorized Signatory · **Tabs:** Branding Assets ( ), Signatories ( )
- **API Endpoints:** `GET /api/certificate-studio/branding`; `GET /api/certificate-studio/signatories`; `GET /api/certificate-studio/folders`; `POST /api/certificate-studio/branding`; `POST /api/certificate-studio/branding/replace`; `DELETE /api/certificate-studio/branding/:param`; `POST /api/certificate-studio/signatories`; `POST /api/certificate-studio/signatories/:param/authorize`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `certificate-studio` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/certificate-designer/[templateId]` — Undo (Ctrl+Z)
- **Source File:** `CMS/src/app/(workspace)/hr/organization/certificate-designer/[templateId]/page.tsx` (2824 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Click any element on the canvas to drag, resize, rotate, and customize its properties.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(8)
- **Buttons & Actions:** Preview PDF, setPreviewPdfUrl(null)}> Close Preview
- **Forms & Inputs:** Layer / Element Name, Transform & Position, Typography, Text / Placeholder Template, Font Family, Font Size (pt), Weight, Text Color, Line Height, Letter Spacing (pt) (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Authoritative PDF Vector Preview · **Tabs:** Properties, Layers ( )
- **API Endpoints:** `GET /api/certificate-studio/branding`; `GET /api/certificate-studio/preview-context`; `GET /api/certificate-studio/branding/primary-logo`; `GET /api/certificate-studio/templates/:param`; `POST /api/certificate-studio/templates/:param/save-design`; `POST /api/certificate-studio/templates/:param/publish`; `POST /api/certificate-studio/templates/preview-pdf`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `certificate-studio` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/certificate-templates` — Enterprise Certificate Template Library
- **Source File:** `CMS/src/app/(workspace)/hr/organization/certificate-templates/page.tsx` (638 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Over 50 ready-made corporate designs across 8 categories, plus visual Canva-style customization and hybrid HTML/background imports.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4)
- **Buttons & Actions:** setPreviewTemplate(null)}> Close Preview, setIsHtmlModalOpen(false)}> Cancel, setIsBgModalOpen(false)}> Cancel
- **Forms & Inputs:** Template Name, Category, CSS Styles (Optional), Artwork File (PNG, JPEG, WEBP, PDF up to 5MB) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/certificate-studio/templates`; `POST /api/certificate-studio/templates/:param/duplicate`; `POST /api/certificate-studio/templates/import/html`; `POST /api/certificate-studio/templates/import/background`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `certificate-studio` · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/departments` — Departments
- **Source File:** `CMS/src/app/(workspace)/hr/organization/departments/page.tsx` (721 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage your company departments and structure.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Branch, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Status
- **Buttons & Actions:** Add Department, Filters, setViewTarget(dept)} >, openEdit(dept)} >, setDeleteConfirmTarget(dept)} >, setPage(page - 1)} > &laquo; Previous, setPage(num)} >, = totalPages} onClick= > Next &raquo;, setViewTarget(null)}> Close, setIsDialogOpen(false)}> Cancel (+2 more)
- **Forms & Inputs:** Department Name, Branch, Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Department · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `PATCH /api/v1/hr/organization/departments/:param/status` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/departments/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/organization/designations` — Designations
- **Source File:** `CMS/src/app/(workspace)/hr/organization/designations/page.tsx` (688 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage job designations and roles within your organization.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Department, Status) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Department
- **Buttons & Actions:** Add Designation, Filters, setViewTarget(desig)} >, openEdit(desig)} >, setDeleteConfirmTarget(desig)} >, setPage(page - 1)} > &laquo; Previous, setPage(num)} >, = totalPages} onClick= > Next &raquo;, setViewTarget(null)}> Close, setIsDialogOpen(false)}> Cancel (+2 more)
- **Forms & Inputs:** Designation Name, Department, Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Designation · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `PATCH /api/v1/hr/organization/designations/:param/status` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/designations/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/organization/document-types` — Document Types
- **Source File:** `CMS/src/app/(workspace)/hr/organization/document-types/page.tsx` (456 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage document types used for employee records.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Required) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2)
- **Buttons & Actions:** Cancel, Search, startEdit(item)} >, setDeleteTarget(item)} >, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description, Required
- **Modals / Dialogs & Tabs:** **Modals:** Delete Document Type · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/document-types` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/organization/document-types/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/document-types` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/document-types/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/holidays` — Holidays
- **Source File:** `CMS/src/app/(workspace)/hr/organization/holidays/page.tsx` (983 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage public and company holidays.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Category, Branches) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Calendar View, Export iCal, Add Holiday, Filters, setViewTarget(holiday)} >, openEdit(holiday)} >, setDeleteConfirmTarget(holiday)} >, setPage(page - 1)} > &laquo; Previous, = totalPages} onClick= > Next &raquo;, Add to Google Calendar (+2 more)
- **Forms & Inputs:** Holiday Name, Date, Category, Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Holiday · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/holiday-types?limit` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/holidays/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/hr/organization/manager-changes` — Reporting Manager Change Requests
- **Source File:** `CMS/src/app/(workspace)/hr/organization/manager-changes/page.tsx` (578 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Review, validate circular hierarchy constraints, approve reporting manager transitions, and track career movement.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Total Requests, Pending Approval, Correction Req., Approved (Future), Applied / Completed
- **Tables / Lists & Charts:** Data Table (Employee, Current Manager, Proposed Manager, Effective Date, Status, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range
- **Buttons & Actions:** openActionDialog(r, "REJECT")} > Reject, openActionDialog(r, "APPROVE")} > Approve, setIsCreateOpen(false)}> Cancel, setIsActionOpen(false)}>Cancel, setViewRecord(null)}>Close
- **Forms & Inputs:** Target Employee, Proposed New Manager, Effective Date, Business Justification & Reason, Reason & Audit Trail (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Request Reporting Manager Change, Reporting Manager Change Details · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/manager-changes/overview`; `GET /api/v1/hr/organization/manager-changes`; `GET /api/v1/hr/employees`; `POST /api/v1/hr/organization/manager-change-request`; `POST /api/v1/hr/organization/manager-changes/:param/action`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/structure` — Organization Tree
- **Source File:** `CMS/src/app/(workspace)/hr/organization/structure/page.tsx` (8 lines) · **Dependencies:** `components/organization/interactive-org-tree.tsx`
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Explore your organization
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Status, Department
- **Buttons & Actions:** Refresh, Fit, Expand All, Collapse All
- **Forms & Inputs:** Department, Designation, Branch, Status
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/tree/summary`; `GET /api/v1/hr/organization/tree/employees`; `GET /api/v1/hr/organization/tree/departments`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/tree/employee/:param`; `GET /api/v1/hr/organization/tree/employee/:param/manager-history`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/organization/suggestions` — Organization Suggestion Box & Idea Hub
- **Source File:** `CMS/src/app/(workspace)/hr/organization/suggestions/page.tsx` (699 lines)
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Review anonymous and attributed employee ideas, workplace improvements, evaluate community upvotes, and record management decisions.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Idea & Summary, Category, Author, Submitted Date, Upvotes, Status, Actions, Color (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Status
- **Buttons & Actions:** setShowResponseModal(false)}> Cancel, setShowCategoryModal(false)}> Cancel
- **Forms & Inputs:** New Status Decision, Feedback & Implementation Plan, Accent Color, Description
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/suggestion-box/stats`; `GET /api/v1/suggestion-box/categories`; `GET /api/v1/suggestion-box/suggestions`; `GET /api/v1/suggestion-box/history`; `POST /api/v1/suggestion-box/suggestions/:param/respond`; `POST /api/v1/suggestion-box/categories`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/hr/organization/tree` — Organization Tree
- **Source File:** `CMS/src/app/(workspace)/hr/organization/tree/page.tsx` (4 lines) · **Dependencies:** `app/(workspace)/hr/organization/structure/page.tsx`, `components/organization/interactive-org-tree.tsx`
- **Navigation Group:** Workforce Management → Organization Structure (Sub-route / Deep Link)
- **Purpose:** Explore your organization
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(8), Status, Department
- **Buttons & Actions:** Refresh, Fit, Expand All, Collapse All
- **Forms & Inputs:** Department, Designation, Branch, Status
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/tree/summary`; `GET /api/v1/hr/organization/tree/employees`; `GET /api/v1/hr/organization/tree/departments`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/tree/employee/:param`; `GET /api/v1/hr/organization/tree/employee/:param/manager-history`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/hr/plant-operations` — Plant Operations — Visitor Gate, Canteen & Uniform / PPE
- **Source File:** `CMS/src/app/(workspace)/hr/plant-operations/page.tsx` (279 lines)
- **Navigation Group:** Workforce Management → Plant Operations (Direct Sidebar Item)
- **Purpose:** Manage factory visitor safety gate passes, subsidized canteen meal payroll deductions, and worker uniform / PPE renewal schedules.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(4)
- **Buttons & Actions:** setMealOpen(true)}> Log Canteen Meal, setPpeOpen(true)}> Issue PPE / Uniform, setVisOpen(true)}> Check-In Visitor, Open Marketplace, setActiveTab(t.id)}>, checkoutVisMut.mutate(v.id)}>Check Out, setVisOpen(false)}>Cancel, addVisMut.mutate()}>Issue Gate Pass, setMealOpen(false)}>Cancel, addMealMut.mutate()}>Log Meal (+2 more)
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** Check-In Plant Visitor, Log Subsidized Canteen Meal, Issue Factory Uniform / PPE Safety Kit · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/plant-ops/overview`; `POST /api/v1/hr/plant-ops/visitors`; `POST /api/v1/hr/plant-ops/visitors/:param/checkout`; `POST /api/v1/hr/plant-ops/canteen`; `POST /api/v1/hr/plant-ops/ppe`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `requireHrOrAdmin` (HR/Admin/Manager role or `hrm.*`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Toast + Query Invalidation

---
*Verification Checksum: 209 / 209 `CMS/src/app/(workspace)/hr/**/page.tsx` routes audited directly from source code.*