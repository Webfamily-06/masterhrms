# MasterHRMS — Complete Employee Self-Service Workflow Audit (101 Pages)

> Phase 3 Deliverable: Exhaustive source-code audit of all 101 Employee Self-Service routes under `CMS/src/app/(workspace)/me/**/page.tsx`.
> **Audit Status:** Re-verified against HEAD commit `e6e90435` (`CMS/src/app/(workspace)/me/**/page.tsx` and imported feature components, including `ApprovalStatusCard` added to `/me/approvals`). **Zero pages skipped (101/101).**

## 1. Executive Audit Summary

- **Total Route Files Audited:** **101** (101/101 = 100% coverage)
- **Unique API Operations Detected:** **390**
- **Route Aliases / Redirects:** **3**
- **Add-on Gated Routes:** **9** (appraisal-cycles, benefits-admin, earned-wage-access, engagement-suite, posh-compliance, smart-attendance, succession-skills, whatsapp-ess-bot, zoom-meetings)
- **Core Module Requirement:** `hrms` (always entitled on base platform unless overridden by Super Admin)

### Mobile Suitability Classification Breakdown

| Classification | Route Count | Mobile Strategy |
|---|---:|---|
| 1. Mobile Full Screen | 12 | Dedicated primary mobile screen or tab with full native UX |
| 2. Mobile Simplified Screen | 14 | Streamlined mobile-first layout focusing on top daily actions & KPIs |
| 3. Mobile Read-only Screen | 1 | Compact mobile summary / KPI cards / read-only list |
| 5. Nested Tab or Subview | 54 | Segmented tab inside a parent Mobile Module Hub (`hr/[module]` or `ess/[module]`) |
| 6. Desktop-only Configuration | 8 | Complex admin/template/statutory/master-setup — keep on Web CMS (optional deep-link notice) |
| 8. Add-on Restricted | 9 | Shown strictly when tenant add-on entitlement is active in `/api/v1/mobile/bootstrap` |
| 9. Route Alias or Redirect | 3 | Do not create duplicate mobile screen; route directly to canonical target |

## 2. Employee Data Isolation & Security Boundary Rules

- Every `/me/*` API endpoint MUST derive the target employee strictly from `req.user.userId` + `req.user.tenantId` via `resolveEmployee()` (`server/src/middleware/employee-context.middleware.ts` & `server/src/routes/me-*.routes.ts`), **never** trusting client-supplied `employeeId` or `tenantId`.
- Employees MUST NOT access `/api/v1/hr/*` administrative routes (enforced by `requireHrOrAdmin` in `server/src/middleware/hr-rbac.middleware.ts`) unless explicitly assigned HR/Manager role or specific HR permissions.
- Sensitive self-service domains (Payslips, Tax Declarations, Form 16, Bank Details, EWA, POSH Confidential Complaints) require active session validation, biometric re-auth option, and zero cross-user caching.

## 3. Complete Route-by-Route Inventory (101 Routes)

Every route below was extracted directly from its `page.tsx` and recursively followed local feature components (depth 2).

### Section: Collaboration (4 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 1 | `/me/notifications` | My Notifications | notifications | 1. Mobile Full Screen | Authenticated Employee | 3 | Skeleton / Inline empty check / Minimal |
| 2 | `/me/notifications/reminders` | My Reminders & Alerts | notifications | 5. Nested Tab or Subview | Authenticated Employee | 4 | Spinner/Loading / Inline empty check / Toast error |
| 3 | `/me/projects` | Access Denied | projects | 1. Mobile Full Screen | perm:`project.dashboard.view`, perm:`project.projects.view` | 18 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 4 | `/me/projects/settings/notifications` | Notifications | projects | 9. Route Alias or Redirect | Authenticated Employee | 0 | None/Static / None / Minimal |

#### `/me/notifications` — My Notifications
- **Source File:** `CMS/src/app/(workspace)/me/notifications/page.tsx` (285 lines)
- **Navigation Group:** Collaboration → notifications (Sub-route / Deep Link)
- **Purpose:** Your personal updates, meeting invitations, workflow alerts, and policy announcements
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** All Notifications, Unread Alerts, Acknowledged
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** setModuleFilter(tab.key)} >, setUnreadOnly(false)} > All Status ( ), setUnreadOnly(true)} > Unread ( ), markReadMutation.mutate(n.id)} > Mark read, Open
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/notifications`; `POST /api/v1/shared/notifications/:param/read` `[CHECK/UNMATCHED]`; `POST /api/v1/shared/notifications/read-all` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Toast + Query Invalidation

#### `/me/notifications/reminders` — My Reminders & Alerts
- **Source File:** `CMS/src/app/(workspace)/me/notifications/reminders/page.tsx` (369 lines)
- **Navigation Group:** Collaboration → notifications (Sub-route / Deep Link)
- **Purpose:** Track personal follow-ups, pending checklist items, and workflow alerts assigned to you.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range, Status
- **Buttons & Actions:** setShowCreateModal(true)} > Set Reminder, setStatusFilter(s)} >, completeMutation.mutate(r.id)} > Mark Done, dismissMutation.mutate(r.id)} > Dismiss, setShowCreateModal(false)}> Cancel
- **Forms & Inputs:** Priority, Due Date, What would you like to be reminded of?
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/internal-reminders?mine` `[CHECK/UNMATCHED]`; `POST /api/v1/internal-reminders` `[CHECK/UNMATCHED]`; `PUT /api/v1/internal-reminders/:param/complete` `[CHECK/UNMATCHED]`; `PUT /api/v1/internal-reminders/:param/dismiss` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/me/projects` — Access Denied
- **Source File:** `CMS/src/app/(workspace)/me/projects/page.tsx` (9 lines) · **Dependencies:** `components/projects-addon/projects-addon-workspace.tsx`, `components/addon-not-installed.tsx`, `components/access-denied.tsx`, `components/projects-addon/types.ts`, `components/projects-addon/projects-left-sidebar.tsx`, `components/projects-addon/tabs/overview-tab.tsx`, `components/projects-addon/tabs/tasks-tab.tsx`, `components/projects-addon/tabs/discussions-tab.tsx`
- **Navigation Group:** Collaboration → projects (Sub-route / Deep Link)
- **Purpose:** Complete multi-view Projects Workspace with Kanban, Table, Timeline, Discussions, Team Members, Notifications, Files, and Integrations.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Project Brief &amp; Delivery Health
- **Tables / Lists & Charts:** Data Table (Name, Date Added, Last Active, Access, Actions, File Name, Date Upload, Last Update (+1 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1), Date/Range, Status
- **Buttons & Actions:** Return to Dashboard, Open Add-ons Marketplace, Back to Dashboard, setCreateOpen(false)}> Cancel, Archive, Delete, Calendar Deadlines, Open My Notes, Sort By, Customize Columns ( ) (+2 more)
- **Forms & Inputs:** Project Name, Description, Section, Accent Dot (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Create New Project, Rename File · **Tabs:** None
- **API Endpoints:** `GET /api/v1/projects/workspace${searchQuery.trim() ` `[CHECK/UNMATCHED]`; `GET /api/v1/projects/:param/workspace-detail`; `POST /api/v1/projects`; `PATCH /api/v1/projects/:param/meta`; `DELETE /api/v1/projects/:param/permanent`; `GET /api/v1/notes?sourceModule&sourceId`; `POST /api/v1/notes`; `DELETE /api/v1/notes/:param`; `POST /api/v1/projects/:param/milestones`; `POST /api/v1/projects/:param/milestones/:param/create-invoice`; `PATCH /api/v1/projects/:param/milestones/:param`; `POST /api/v1/projects/:param/tasks`; `PUT /api/v1/projects/:param/tasks/:param`; `DELETE /api/v1/projects/:param/tasks/:param`; `GET /api/v1/projects/:param/sprints`; `POST /api/v1/projects/:param/tasks/bulk`; `PUT /api/v1/projects/:param/workflow-states`; `GET /api/v1/projects/:param/discussions${search.trim() ` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** `project.dashboard.view`, `project.projects.view`, `project.tasks.view`
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/projects/settings/notifications` — Notifications
- **Source File:** `CMS/src/app/(workspace)/me/projects/settings/notifications/page.tsx` (6 lines)
- **Navigation Group:** Collaboration → projects (Sub-route / Deep Link)
- **Purpose:** Route alias/redirect to `/me/notifications`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/me/notifications`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

### Section: Communication & Content (8 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 5 | `/me/documents` | Document Center | Documents & Contracts | 1. Mobile Full Screen | Authenticated Employee | 9 | Skeleton / Inline empty check / Toast error |
| 6 | `/me/documents/acknowledgements` | Acknowledgments | Documents & Contracts | 5. Nested Tab or Subview | Authenticated Employee | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 7 | `/me/documents/contracts` | Employee Contracts | Documents & Contracts | 5. Nested Tab or Subview | Authenticated Employee | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 8 | `/me/documents/requests` | My Document & Letter Requests | Documents & Contracts | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 9 | `/me/files` | Close details pane | File Manager | 2. Mobile Simplified Screen | Authenticated Employee | 16 | Skeleton / Inline empty check / Error UI + Toast |
| 10 | `/me/media` | Media Library | Media Library | 9. Route Alias or Redirect | Authenticated Employee | 0 | Spinner/Loading / None / Minimal |
| 11 | `/me/meetings` | Meetings, Bookings & Conferencing | Meetings | 1. Mobile Full Screen | Authenticated Employee | 18 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 12 | `/me/meetings/action-items` | Action Items | Meetings | 5. Nested Tab or Subview | Authenticated Employee | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |

#### `/me/documents` — Document Center
- **Source File:** `CMS/src/app/(workspace)/me/documents/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/documents/page.tsx`, `components/humanizen/hz-ui.tsx`, `components/humanizen/hz-document-review-drawer.tsx`
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Store, publish, organize, and track employee acknowledgments for official HR policies and documents.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Categories, Upload Document, Clear Filters, setPage(pNum)} >, = totalPages} onClick= > Next », setFormOpen(false)} > Cancel, setStatusTarget(null)}> Cancel, setViewTarget(null)}> Close, setDeleteTarget(null)}> Cancel, signOffMutation.mutate(ap.role)}> Sign (+1 more)
- **Forms & Inputs:** Description, Effective Date, Expiry Date, Audience Access Policy, Folder Retention Policy (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Update Document Status, Delete Document · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/documents/categories`; `PUT /api/v1/hr/documents/:param`; `POST /api/v1/hr/documents`; `PATCH /api/v1/hr/documents/:param/status`; `DELETE /api/v1/hr/documents/:param`; `POST /api/v1/hr/documents/:param/download`; `GET /api/v1/figma-suite/documents/:param/workspace`; `POST /api/v1/figma-suite/documents/:param/markup`; `POST /api/v1/figma-suite/documents/:param/signoff`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/documents/acknowledgements` — Acknowledgments
- **Source File:** `CMS/src/app/(workspace)/me/documents/acknowledgements/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/documents/acknowledgements/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/documents/contracts` — Employee Contracts
- **Source File:** `CMS/src/app/(workspace)/me/documents/contracts/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/documents/contracts/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/documents/requests` — My Document & Letter Requests
- **Source File:** `CMS/src/app/(workspace)/me/documents/requests/page.tsx` (201 lines)
- **Navigation Group:** Communication & Content → Documents & Contracts (Direct Sidebar Item)
- **Purpose:** Request official experience certificates, bonafide letters, or embassy visa NOCs.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Letter Type, Purpose, Requested Date, Status, HR Remarks) · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** setIsModalOpen(false)}>Cancel
- **Forms & Inputs:** Letter Type, Purpose / Bank / Authority Details (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Request Official HR Document · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/documents/requests`; `POST /api/v1/me/documents/requests`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/files` — Close details pane
- **Source File:** `CMS/src/app/(workspace)/me/files/page.tsx` (9 lines) · **Dependencies:** `components/apps/file-manager/unified-file-manager.tsx`, `components/apps/file-manager/share-dialog.tsx`, `components/files/document-preview-modal.tsx`
- **Navigation Group:** Communication & Content → File Manager (Direct Sidebar Item)
- **Purpose:** Employee Communication & Content screen (Close details pane) that lists/manages records, supports creation/editing forms, organizes 1 sub-tabs.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Type, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Download ZIP, Scan, setView("details")} title="Details View" >, setView("grid")} title="Grid View" >, setView("list")} title="List View" >, Create Folder, Save Changes, Move Here, Share, setZoom(100)} title="Reset Zoom" > (+2 more)
- **Forms & Inputs:** Folder Name, New Name, Destination Folder, Add people, teams, or departments, Public URL, Link Expiry (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** File Details · **Tabs:** Internal Collaborators
- **API Endpoints:** `GET /api/v1/v1/files/stats`; `GET /api/v1/v1/files`; `POST /api/v1/v1/files/folder`; `POST /api/v1/v1/files/:param/star`; `PATCH /api/v1/v1/files/:param/rename`; `PATCH /api/v1/v1/files/:param/move`; `POST /api/v1/v1/files/restore`; `POST /api/v1/v1/files/trash`; `POST /api/v1/v1/files/purge`; `GET /api/v1/v1/files/nodes/:param/download` `[CHECK/UNMATCHED]`; `GET /api/v1/v1/files/:param/acls`; `GET /api/v1/v1/files/principals/search?q`; `POST /api/v1/v1/files/:param/acls`; `DELETE /api/v1/v1/files/:param/acls/:param`; `POST /api/v1/v1/files/:param/public-link`; `DELETE /api/v1/v1/files/:param/public-link`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/me/media` — Media Library
- **Source File:** `CMS/src/app/(workspace)/me/media/page.tsx` (21 lines)
- **Navigation Group:** Communication & Content → Media Library (Direct Sidebar Item)
- **Purpose:** Route alias/redirect to `/me/files`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/me/files`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/meetings` — Meetings, Bookings & Conferencing
- **Source File:** `CMS/src/app/(workspace)/me/meetings/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/meetings/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/meetings/action-items` — Action Items
- **Source File:** `CMS/src/app/(workspace)/me/meetings/action-items/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/meetings/action-items/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

### Section: Employee Self-Service (8 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 13 | `/me` | Me | Root | 2. Mobile Simplified Screen | Authenticated Employee | 0 | None/Static / None / Minimal |
| 14 | `/me/account` | My Account | account | 2. Mobile Simplified Screen | Authenticated Employee | 7 | Spinner/Loading / None / Toast error |
| 15 | `/me/awards` | My Awards & Recognitions | awards | 2. Mobile Simplified Screen | Authenticated Employee | 5 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 16 | `/me/feedback` | Feedback & Suggestions | feedback | 2. Mobile Simplified Screen | Authenticated Employee | 4 | Spinner/Loading / Inline empty check / Toast error |
| 17 | `/me/notes` | My Notes | notes | 2. Mobile Simplified Screen | Authenticated Employee | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 18 | `/me/team` | My Team | team | 2. Mobile Simplified Screen | Authenticated Employee | 1 | Skeleton / Inline empty check / Minimal |
| 19 | `/me/team/hub` | Manager Self-Service Hub | team | 5. Nested Tab or Subview | Authenticated Employee | 5 | Spinner/Loading / Inline empty check / Toast error |
| 20 | `/me/zoom-meetings` | Zoom Meetings | zoom-meetings | 8. Add-on Restricted | addon:`zoom-meetings` | 6 | Spinner/Loading / Inline empty check / Toast error |

#### `/me` — Me
- **Source File:** `CMS/src/app/(workspace)/me/page.tsx` (8 lines)
- **Navigation Group:** Employee Self-Service → Root (Sub-route / Deep Link)
- **Purpose:** Employee Employee Self-Service screen (Me) that renders workspace view.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/account` — My Account
- **Source File:** `CMS/src/app/(workspace)/me/account/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/me/profile/page.tsx`, `components/profile/my-profile-view.tsx`
- **Navigation Group:** Employee Self-Service → account (Sub-route / Deep Link)
- **Purpose:** Manage your personal employment record, contact channels, masked statutory & banking credentials, and linked sign-in accounts.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(3)
- **Buttons & Actions:** Edit Contact, setIsDirectEditOpen(false)}>Cancel, setIsChangeRequestOpen(false)}>Cancel
- **Forms & Inputs:** Current Password, New Password, Confirm New Password, Email Confirmation OTP, Primary Phone, Gender, Field Category, Target Field, Proposed New Value (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Edit Contact Profile, Submit Profile Change Request · **Tabs:** None
- **API Endpoints:** `POST /api/v1/auth/change-password/request-otp`; `POST /api/v1/auth/change-password`; `POST /api/v1/auth/profile/avatar`; `DELETE /api/v1/auth/profile/avatar`; `GET /api/v1/me/profile`; `PUT /api/v1/me/profile`; `POST /api/v1/me/profile/change-requests`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/awards` — My Awards & Recognitions
- **Source File:** `CMS/src/app/(workspace)/me/awards/page.tsx` (910 lines)
- **Navigation Group:** Employee Self-Service → awards (Sub-route / Deep Link)
- **Purpose:** Your verified corporate merit achievements, honors, commendation badges, and downloadable certificates.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Nomination No, Nominee, Category, Citation, Date Submitted, Status, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** setViewNomination(nom)} > View Details, Verify Authenticity
- **Forms & Inputs:** Select Colleague, Recognition Category, Citation & Reason for Recognition, Achievements & Deliverables (Optional), Supporting Link / Evidence (Optional)
- **Modals / Dialogs & Tabs:** **Modals:** Nomination Status & Details · **Tabs:** None
- **API Endpoints:** `GET /api/me/awards`; `GET /api/me/awards/nominations`; `GET /api/employees?limit`; `GET /api/hr/organization/award-types?status&limit` `[CHECK/UNMATCHED]`; `POST /api/me/awards/nominations`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/feedback` — Feedback & Suggestions
- **Source File:** `CMS/src/app/(workspace)/me/feedback/page.tsx` (475 lines)
- **Navigation Group:** Employee Self-Service → feedback (Sub-route / Deep Link)
- **Purpose:** Share ideas to improve workplace culture, propose new features, upvote colleague suggestions, and track management decisions.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2)
- **Buttons & Actions:** setShowCreateModal(false)}> Cancel, Submit Idea, setShowDetailItem(null)}> Close
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/suggestion-box/categories`; `GET /api/v1/suggestion-box/suggestions`; `POST /api/v1/suggestion-box/suggestions`; `POST /api/v1/suggestion-box/suggestions/:param/vote`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/notes` — My Notes
- **Source File:** `CMS/src/app/(workspace)/me/notes/page.tsx` (693 lines)
- **Navigation Group:** Employee Self-Service → notes (Sub-route / Deep Link)
- **Purpose:** Quick personal notes, meeting minutes, daily reminders, and scratchpad memos.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4)
- **Buttons & Actions:** Export Notes, New Note, setIsModalOpen(false)}> Cancel
- **Forms & Inputs:** Title, Category Tag, Priority, Note Body
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/notes?isTrash`; `POST /api/v1/notes`; `PUT /api/v1/notes/:param`; `DELETE /api/v1/notes/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/team` — My Team
- **Source File:** `CMS/src/app/(workspace)/me/team/page.tsx` (161 lines)
- **Navigation Group:** Employee Self-Service → team (Sub-route / Deep Link)
- **Purpose:** Manage and review your direct reports, attendance statuses, and performance overview.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Manager Hub, Team Approvals
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/employees`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/team/hub` — Manager Self-Service Hub
- **Source File:** `CMS/src/app/(workspace)/me/team/hub/page.tsx` (685 lines)
- **Navigation Group:** Employee Self-Service → team (Sub-route / Deep Link)
- **Purpose:** Oversee direct reports, review pending leave requests, attendance punch corrections, and statutory profile changes.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee, Leave Type, Date Range, Duration, Reason, Actions, Attendance Date, Proposed Timings (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Date/Range
- **Buttons & Actions:** Team Roster, Approvals Console, Cancel, Confirm Rejection
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/team`; `GET /api/v1/me/team/approvals`; `POST /api/v1/me/team/leaves/:param/action`; `POST /api/v1/me/team/regularizations/:param/action`; `POST /api/v1/me/team/profile-changes/:param/action`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/zoom-meetings` — Zoom Meetings
- **Source File:** `CMS/src/app/(workspace)/me/zoom-meetings/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/zoom-meetings/page.tsx`
- **Navigation Group:** Employee Self-Service → zoom-meetings (Sub-route / Deep Link)
- **Purpose:** Schedule, manage, and start video meetings seamlessly with Zoom.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Date/Range
- **Buttons & Actions:** setFormOpen(false)} > Cancel, setViewTarget(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Passcode, Invite Employees, Description / Agenda
- **Modals / Dialogs & Tabs:** **Modals:** Delete Zoom Meeting · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/zoom-meetings`; `GET /api/v1/hr/employees?limit`; `PUT /api/v1/hr/zoom-meetings/:param`; `POST /api/v1/hr/zoom-meetings`; `PATCH /api/v1/hr/zoom-meetings/:param/status`; `DELETE /api/v1/hr/zoom-meetings/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `zoom-meetings` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: Finance & Assets (14 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 21 | `/me/assets` | Assets | Assets Management | 1. Mobile Full Screen | Authenticated Employee | 9 | Spinner/Loading / Inline empty check / Toast error |
| 22 | `/me/assets/dashboard` | My Assets & Equipment | Assets Management | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Animated <EmptyState> / Minimal |
| 23 | `/me/assets/depreciations` | Asset Valuation & Depreciation | Assets Management | 6. Desktop-only Configuration | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 24 | `/me/assets/requests` | My Equipment Requests | Assets Management | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 25 | `/me/assets/types` | Asset Categories & Equipment Types | Assets Management | 6. Desktop-only Configuration | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 26 | `/me/benefits` | My Benefits, Insurance e-Cards & ESOPs | My Benefits & ESOPs | 8. Add-on Restricted | addon:`benefits-admin` | 3 | Spinner/Loading / Inline empty check / Toast error |
| 27 | `/me/payroll` | Download PDF Payslips | Payroll Management | 1. Mobile Full Screen | Authenticated Employee | 4 | Skeleton / Inline empty check / Toast error |
| 28 | `/me/payroll/ewa` | Earned Wage Access (Instant Salary) | Earned Wage Access (EWA) | 8. Add-on Restricted | addon:`earned-wage-access` | 2 | Spinner/Loading / Inline empty check / Toast error |
| 29 | `/me/payroll/payslips` | My Payslips & Tax Center | Payroll Management | 5. Nested Tab or Subview | Authenticated Employee | 4 | Skeleton / Inline empty check / Toast error |
| 30 | `/me/payroll/reimbursements-loans` | My Reimbursements & Loans | Payroll Management | 5. Nested Tab or Subview | Authenticated Employee | 3 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 31 | `/me/payroll/revisions` | Salary Revisions & Retroactive Arrears | Payroll Management | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 32 | `/me/payroll/salary` | My Compensation & CTC Structure | Payroll Management | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / None / Minimal |
| 33 | `/me/payroll/statutory-forms` | Statutory Certificates & PF/ESI Forms | Payroll Management | 6. Desktop-only Configuration | Authenticated Employee | 2 | Spinner/Loading / None / Toast error |
| 34 | `/me/payroll/tax` | Tax Declarations & Investment Proofs | Payroll Management | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |

#### `/me/assets` — Assets
- **Source File:** `CMS/src/app/(workspace)/me/assets/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/assets/page.tsx`
- **Navigation Group:** Finance & Assets → Assets Management (Direct Sidebar Item)
- **Purpose:** Track and manage company assets and their assignments.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Assigned To, Asset Code, Status, Location, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(10), Date/Range
- **Buttons & Actions:** Dashboard, Depreciation Report, Add Asset, Filters, Reset, = totalPages} onClick= > Next, setIsAssetModalOpen(false)} > Cancel, setAssignTarget(null)}> Cancel, setReturnTarget(null)}> Cancel, setMaintTarget(null)}> Cancel (+1 more)
- **Forms & Inputs:** Description, Supplier, Warranty Information, Warranty Expiry Date, Images, Documents, Depreciation Method, Useful Life (Years), Salvage Value (INR), Notes (+2 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Assign Asset, Return Asset, Schedule Maintenance, Delete Asset · **Tabs:** None
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/v1/me/assets`; `GET /api/v1/hr/assets`; `PUT /api/v1/hr/assets/:param`; `POST /api/v1/hr/assets`; `POST /api/v1/hr/assets/:param/assign`; `POST /api/v1/hr/assets/:param/return`; `POST /api/v1/hr/assets/:param/maintenance`; `DELETE /api/v1/hr/assets/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/assets/dashboard` — My Assets & Equipment
- **Source File:** `CMS/src/app/(workspace)/me/assets/dashboard/page.tsx` (124 lines)
- **Navigation Group:** Finance & Assets → Assets Management (Direct Sidebar Item)
- **Purpose:** View your currently assigned company hardware, peripherals, and submit new requests.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Assigned Devices, Pending Acknowledgements, Equipment Requests
- **Tables / Lists & Charts:** Data Table (Asset Name, Asset Tag, Assigned Date, Condition, Acknowledgement) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Request Equipment, View All
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/assets/dashboard`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Minimal | Success: Read-only/None

#### `/me/assets/depreciations` — Asset Valuation & Depreciation
- **Source File:** `CMS/src/app/(workspace)/me/assets/depreciations/page.tsx` (86 lines)
- **Navigation Group:** Finance & Assets → Assets Management (Sub-route / Deep Link)
- **Purpose:** View estimated net book value, useful life, and straight-line depreciation amortization for equipment in your custody.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Custody Equipment Depreciation Schedule
- **Tables / Lists & Charts:** Data Table (Asset Name / Tag, Category, Assigned Date, Purchase Cost, Est. Current Value, Depreciation Method) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/assets`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/assets/requests` — My Equipment Requests
- **Source File:** `CMS/src/app/(workspace)/me/assets/requests/page.tsx` (235 lines)
- **Navigation Group:** Finance & Assets → Assets Management (Direct Sidebar Item)
- **Purpose:** Submit requisitions for replacement laptops, external monitors, mice, or developer peripherals.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Requested Item, Category, Quantity, Business Purpose, Priority, Date, Status) · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** setIsModalOpen(false)}>Cancel
- **Forms & Inputs:** Item Name & Model, Quantity, Priority, Justification / Purpose (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Request Hardware / Peripherals · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/assets/requests`; `POST /api/v1/me/assets/requests`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/assets/types` — Asset Categories & Equipment Types
- **Source File:** `CMS/src/app/(workspace)/me/assets/types/page.tsx` (74 lines)
- **Navigation Group:** Finance & Assets → Assets Management (Sub-route / Deep Link)
- **Purpose:** Browse company equipment categories, default replacement cycles, and device provisioning standards.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Hardware & Software Asset Catalog
- **Tables / Lists & Charts:** Data Table (Category Name, Class, Useful Life, Depreciation Rate, Description) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/assets/types`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/benefits` — My Benefits, Insurance e-Cards & ESOPs
- **Source File:** `CMS/src/app/(workspace)/me/benefits/page.tsx` (223 lines)
- **Navigation Group:** Finance & Assets → My Benefits & ESOPs (Direct Sidebar Item)
- **Purpose:** Enroll dependents in GMC/GPA/GTL plans, inspect monthly top-up payroll deductions, file claims, view Corporate NPS tax shield, and track vested ESOPs.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** My Active Coverages &amp; e-Cards, Available Corporate Benefit Plans, My ESOP Grants &amp; Vesting, My Insurance Claims
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** Open Marketplace, setEnrollPlan(p)}>Enroll, setEnrollPlan(null)}>Cancel, enrollMut.mutate()}>Confirm Enrollment, setClaimOpen(false)}>Cancel, claimMut.mutate()}>Submit Claim
- **Forms & Inputs:** Voluntary Top-Up Cover (INR), Dependent Name (Optional), Relationship
- **Modals / Dialogs & Tabs:** **Modals:** Submit Insurance Claim · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/benefits/my-benefits`; `POST /api/v1/me/benefits/enroll`; `POST /api/v1/me/benefits/claims`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `benefits-admin` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/payroll` — Download PDF Payslips
- **Source File:** `CMS/src/app/(workspace)/me/payroll/page.tsx` (755 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Inspect itemized earnings & deductions, 6-month take-home trends, statutory tax & PF forms, or message Payroll.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Pay Period, Gross, Deductions, Net Pay, Status, Inspect) · **Charts:** ApexChart
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** View Salary Structure, PDF Archive, Manage Tax, Download Forms, setAskPayrollOpen(false)}> Cancel
- **Forms & Inputs:** Topic, Subject, Details
- **Modals / Dialogs & Tabs:** **Modals:** Ask Payroll Team · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/payroll/payslips`; `GET /api/v1/me/payroll/statutory-forms`; `GET /api/v1/me/payroll/tax`; `POST /api/v1/me/tickets`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/me/payroll/ewa` — Earned Wage Access (Instant Salary)
- **Source File:** `CMS/src/app/(workspace)/me/payroll/ewa/page.tsx` (104 lines)
- **Navigation Group:** Finance & Assets → Earned Wage Access (EWA) (Direct Sidebar Item)
- **Purpose:** Access a portion of your already-earned monthly salary anytime with zero interest — automatically adjusted in your next payslip.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Available Accrued Balance, My Drawdown &amp; Recovery History
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Open Marketplace
- **Forms & Inputs:** Amount to Withdraw (INR)
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/ewa/my-ewa`; `POST /api/v1/me/ewa/drawdown`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `earned-wage-access` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/payroll/payslips` — My Payslips & Tax Center
- **Source File:** `CMS/src/app/(workspace)/me/payroll/payslips/page.tsx` (390 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Inspect net pay split, month-over-month variances, statutory Form 16 certificates, or ask Payroll directly.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Take-Home vs. Statutory Split
- **Tables / Lists & Charts:** Data Table (Period, Gross, Deductions, Net Pay, Actions) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** }> Inspect, askMutation.mutate()} disabled= >, setAskOpen(false)}>Close
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Ask Payroll About This Payslip · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/payroll/payslips`; `GET /api/v1/me/payroll/statutory-forms`; `GET /api/v1/figma-suite/me/payslips/:param/ask`; `POST /api/v1/figma-suite/me/payslips/:param/ask`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/me/payroll/reimbursements-loans` — My Reimbursements & Loans
- **Source File:** `CMS/src/app/(workspace)/me/payroll/reimbursements-loans/page.tsx` (491 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Track your approved expense claim payouts and active loan / advance EMI schedules.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Active Loans, Outstanding Balance, Monthly EMI Deducted, Expense Claims, Loan Repayment Portfolio, My Expense Reimbursements
- **Tables / Lists & Charts:** Data Table (Type, Principal, Monthly EMI, Tenure, Outstanding, Status, Action, Expense Title (+2 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** refetch()} className="gap-1.5"> Refresh, setClaimModalOpen(false)}> Cancel, setLoanRequestModalOpen(false)}> Cancel, setSelectedLoan(null)}>Close
- **Forms & Inputs:** Expense Title, Amount (₹), Expense Date, Merchant / Vendor, Notes / Receipt Reference, Request Type, Requested Principal (₹), Repayment Tenure (Months), Reason & Justification
- **Modals / Dialogs & Tabs:** **Modals:** Submit Expense Reimbursement Claim, Request Employee Loan or Salary Advance, Repayment Schedule · **Tabs:** My Loans & Advances ( ), Expense Claims ( )
- **API Endpoints:** `GET /api/v1/me/payroll/reimbursements-loans`; `POST /api/v1/me/payroll/loans/request`; `POST /api/v1/me/payroll/reimbursements`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/payroll/revisions` — Salary Revisions & Retroactive Arrears
- **Source File:** `CMS/src/app/(workspace)/me/payroll/revisions/page.tsx` (417 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Review applied increment cycles, inspect your official revision letters, sign via the Sandbox e-Sign adapter, and track auto-queued payroll arrears.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Salary Revision History &amp; Official Letters, Retroactive Payroll Arrears
- **Tables / Lists & Charts:** Data Table (Arrear Period, Months, Monthly Diff, Total Arrear, Payroll Status, Remarks) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Open Marketplace, Print / Save PDF, setViewingLetter(null)}> Close
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/compensation/my-revisions`; `POST /api/v1/me/compensation/revisions/:param/esign`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/payroll/salary` — My Compensation & CTC Structure
- **Source File:** `CMS/src/app/(workspace)/me/payroll/salary/page.tsx` (185 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** View your active compensation components, monthly gross salary, and historical revision timeline.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Annual CTC, Monthly Gross, Tax Regime, Revisions Count, Active Component Breakdown, Salary Revision Timeline
- **Tables / Lists & Charts:** Data Table (Component, Type, Monthly Amount, Annualized, Effective Date, Annual CTC, Monthly Gross, Remarks (+1 more)) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** refetch()} className="gap-1.5"> Refresh
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/payroll/salary`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/payroll/statutory-forms` — Statutory Certificates & PF/ESI Forms
- **Source File:** `CMS/src/app/(workspace)/me/payroll/statutory-forms/page.tsx` (118 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Download your annual Form 16 TDS certificate, investment declaration Form 12BB, and pre-filled EPF declarations.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** refetch()} className="gap-1.5"> Refresh
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/payroll/statutory-forms`; `GET /api/v1/me/payroll/statutory-forms/:param/download`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Toast error | Success: Toast

#### `/me/payroll/tax` — Tax Declarations & Investment Proofs
- **Source File:** `CMS/src/app/(workspace)/me/payroll/tax/page.tsx` (296 lines)
- **Navigation Group:** Finance & Assets → Payroll Management (Direct Sidebar Item)
- **Purpose:** Declare Section 80C, 80D Mediclaim, HRA rent, and investment exemptions for TDS optimization.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Active Financial Year, Selected Tax Regime, Total Claimed, Declaration Status, Chapter VI-A Deductions, House Rent Allowance (HRA), Attached Proof Documents
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** refetch()} className="gap-1.5"> Refresh
- **Forms & Inputs:** Select Tax Regime, Section 80C (PPF, ELSS, EPF, Life Insurance), Section 80D (Health Insurance Premium), Home Loan Interest (Section 24), Annual House Rent Paid (₹), Landlord Full Name, Landlord PAN
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/payroll/tax`; `POST /api/v1/me/payroll/tax/declare`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: Manager-only (1 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 35 | `/me/approvals` | Approvals & Decisions | Approvals | 2. Mobile Simplified Screen | Authenticated Employee | 6 | Spinner/Loading / Inline empty check / Toast error |

#### `/me/approvals` — Approvals & Decisions
- **Source File:** `CMS/src/app/(workspace)/me/approvals/page.tsx` (571 lines)
- **Navigation Group:** Manager-only → Approvals (Direct Sidebar Item)
- **Purpose:** Review, authorize, and track workflow approval requests submitted by your team or assigned to you.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Pending My Action, Leave Requests, Attendance Regularizations, Profile Changes, My Submitted Requests, Approval Decision History
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(1), Date/Range
- **Buttons & Actions:** Cancel
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** Pending My Review ( ), My Submitted Requests, Decision History
- **API Endpoints:** `GET /api/v1/me/team/approvals`; `GET /api/v1/me/approvals`; `POST /api/v1/me/team/leaves/:param/action`; `POST /api/v1/me/team/regularizations/:param/action`; `POST /api/v1/me/team/profile-changes/:param/action`; `POST /api/v1/shared/approvals/:param/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: My Account (6 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 36 | `/me/helpdesk` | Internal Helpdesk & Employee Support | Helpdesk | 2. Mobile Simplified Screen | Authenticated Employee | 7 | Spinner/Loading / Inline empty check / Toast error |
| 37 | `/me/posh` | Confidential POSH / Safe Workplace Portal | POSH Safe Workplace | 8. Add-on Restricted | addon:`posh-compliance` | 2 | Spinner/Loading / Inline empty check / Toast error |
| 38 | `/me/profile` | My Account | My Profile | 1. Mobile Full Screen | Authenticated Employee | 10 | Skeleton / None / Error UI + Toast |
| 39 | `/me/profile/change-requests` | Profile Change Requests | My Profile | 5. Nested Tab or Subview | Authenticated Employee | 4 | Skeleton / Inline empty check / Toast error |
| 40 | `/me/settings` | My Settings | My Settings | 6. Desktop-only Configuration | Authenticated Employee | 14 | Skeleton / Inline empty check / Error UI + Toast |
| 41 | `/me/whatsapp-assistant` | WhatsApp HR Assistant | WhatsApp HR Assistant | 8. Add-on Restricted | addon:`whatsapp-ess-bot` | 2 | Spinner/Loading / Inline empty check / Toast error |

#### `/me/helpdesk` — Internal Helpdesk & Employee Support
- **Source File:** `CMS/src/app/(workspace)/me/helpdesk/page.tsx` (1098 lines)
- **Navigation Group:** My Account → Helpdesk (Direct Sidebar Item)
- **Purpose:** Internal organization support ticketing for IT hardware, payroll queries, leave policies, and facility issues with SLA tracking.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Ticket Code & Subject, Requester Staff, Category, Priority, Assigned Agent, Status, Actions, Priority Tier (+2 more)) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(7)
- **Buttons & Actions:** handleDeleteSla(sla.id)} >, setIsCreateTicketOpen(false)}> Cancel, setIsSlaModalOpen(false)}> Cancel, Save SLA Policy, setSelectedTicketPassport(null)}> Close
- **Forms & Inputs:** Requester Staff Employee, Ticket Subject, Category, Priority, Description & Issue Details, Priority Tier, Description & Trigger Conditions, First Response, Resolution Target, Escalation Time (+1 more)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** Active Tickets ( ), Help Desk Dashboard, SLA Policies ( )
- **API Endpoints:** `GET /api/v1/employees`; `GET /api/v1/helpdesk/summary/stats`; `POST /api/v1/me/tickets`; `POST /api/v1/helpdesk/tickets`; `POST /api/v1/helpdesk/tickets/:param/comments`; `PUT /api/v1/helpdesk/tickets/:param/status`; `DELETE /api/v1/helpdesk/tickets/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/posh` — Confidential POSH / Safe Workplace Portal
- **Source File:** `CMS/src/app/(workspace)/me/posh/page.tsx` (135 lines)
- **Navigation Group:** My Account → POSH Safe Workplace (Direct Sidebar Item)
- **Purpose:** Lodge a strictly confidential complaint under the POSH Act, 2013 directly to the Internal Complaints Committee (ICC) and track the 90-day statutory inquiry timeline.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Lodge Confidential POSH Complaint, Internal Complaints Committee (ICC), My Submitted Cases
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Open Marketplace
- **Forms & Inputs:** Respondent Name / Role, Incident Date, Incident Description
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/posh/my-cases`; `POST /api/v1/me/posh/cases`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `posh-compliance` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/profile` — My Account
- **Source File:** `CMS/src/app/(workspace)/me/profile/page.tsx` (8 lines) · **Dependencies:** `components/profile/my-profile-view.tsx`, `components/profile/linked-accounts-card.tsx`, `components/humanizen/hz-ui.tsx`
- **Navigation Group:** My Account → My Profile (Direct Sidebar Item)
- **Purpose:** Manage your personal employment record, contact channels, masked statutory & banking credentials, and linked sign-in accounts.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3)
- **Buttons & Actions:** Edit Contact, setIsDirectEditOpen(false)}>Cancel, setIsChangeRequestOpen(false)}>Cancel, refetch()}> Retry
- **Forms & Inputs:** Current Password, New Password, Confirm New Password, Email Confirmation OTP, Primary Phone, Gender, Field Category, Target Field, Proposed New Value (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Edit Contact Profile, Submit Profile Change Request · **Tabs:** None
- **API Endpoints:** `POST /api/v1/auth/change-password/request-otp`; `POST /api/v1/auth/change-password`; `POST /api/v1/auth/profile/avatar`; `DELETE /api/v1/auth/profile/avatar`; `GET /api/v1/me/profile`; `PUT /api/v1/me/profile`; `POST /api/v1/me/profile/change-requests`; `GET /api/v1/auth/oauth/linked`; `POST /api/v1/auth/oauth/link/:param/start`; `DELETE /api/v1/auth/oauth/linked/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: None | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/me/profile/change-requests` — Profile Change Requests
- **Source File:** `CMS/src/app/(workspace)/me/profile/change-requests/page.tsx` (933 lines)
- **Navigation Group:** My Account → My Profile (Sub-route / Deep Link)
- **Purpose:** Submit and track self-service updates for personal, banking, address, and statutory information.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Request History & Tracking
- **Tables / Lists & Charts:** Data Table (Category, Proposed Changes, Document Proof, Submitted, Status, Feedback / Notes, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** New Change Request, setActiveTab("ALL")} > All, setActiveTab("PENDING")} > Pending ( ), setActiveTab("APPROVED")} > Approved ( ), setActiveTab("DRAFT")} > Drafts ( ), setIsNewRequestOpen(false)} > Cancel, setIsDetailsOpen(false)}> Close
- **Forms & Inputs:** Request Category, First Name, Last Name, Date of Birth, Gender, Contact Phone, Marital Status, Blood Group, Father / Spouse Name, Address Line 1 (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/profile/change-requests`; `PUT /api/v1/me/profile/change-requests/:param`; `POST /api/v1/me/profile/change-requests`; `DELETE /api/v1/me/profile/change-requests/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/settings` — My Settings
- **Source File:** `CMS/src/app/(workspace)/me/settings/page.tsx` (860 lines) · **Dependencies:** `components/settings/user-email-accounts-settings.tsx`, `components/profile/linked-accounts-card.tsx`
- **Navigation Group:** My Account → My Settings (Direct Sidebar Item)
- **Purpose:** Configure your personal workspace appearance, notification schedule, account credentials, and email connections.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(7)
- **Buttons & Actions:** Live Button Preview, Add Email Account, refetch()} className="mt-2"> Retry Loading, Configure First Mailbox, setIsFormOpen(false)}> Cancel, setIsTestEmailModalOpen(false)}> Cancel, refetch()}> Retry
- **Forms & Inputs:** Display Language, Personal Timezone, Date Format, Time Format, Week Start Day, Email Alerts, In-App Notification Dock, Desktop & Mobile Push Alerts, Enable Quiet Hours, Quiet Hours Start (+4 more) (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** Appearance & Locale, Notifications & Quiet Hours, Account Security & 2FA, Personal Email Accounts
- **API Endpoints:** `PUT /api/v1/v1/settings/user/user` `[CHECK/UNMATCHED]`; `POST /api/v1/v1/settings/user/user/reset` `[CHECK/UNMATCHED]`; `POST /api/v1/auth/change-password`; `GET /api/v1/user/email-accounts`; `PUT /api/v1/user/email-accounts/:param`; `POST /api/v1/user/email-accounts`; `DELETE /api/v1/user/email-accounts/:param`; `POST /api/v1/user/email-accounts/:param/set-default`; `POST /api/v1/user/email-accounts/:param/test-incoming`; `POST /api/v1/user/email-accounts/:param/test-outgoing`; `POST /api/v1/user/email-accounts/:param/send-test`; `GET /api/v1/auth/oauth/linked`; `POST /api/v1/auth/oauth/link/:param/start`; `DELETE /api/v1/auth/oauth/linked/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/me/whatsapp-assistant` — WhatsApp HR Assistant
- **Source File:** `CMS/src/app/(workspace)/me/whatsapp-assistant/page.tsx` (151 lines)
- **Navigation Group:** My Account → WhatsApp HR Assistant (Direct Sidebar Item)
- **Purpose:** Check leave balances, apply for leave, view payslips & Form 130, create helpdesk tickets, or approve team requests via simple chat commands.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** MasterHRMS Conversational ESS Bot
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Open Marketplace, sendMut.mutate(cmd)} >, sendMut.mutate(undefined)}> Send
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/whatsapp-bot/my-chat`; `POST /api/v1/me/whatsapp-bot/send`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `whatsapp-ess-bot` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Query Refresh

### Section: Overview (8 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 42 | `/me/calendar` | My Schedules & Calendar | Calendar | 1. Mobile Full Screen | perm:`view` | 13 | Spinner/Loading / Inline empty check / Error UI + Toast |
| 43 | `/me/chat` | Video Call | Chat | 1. Mobile Full Screen | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 44 | `/me/chat/calls` | Video Call | Chat | 5. Nested Tab or Subview | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 45 | `/me/chat/contacts` | Video Call | Chat | 5. Nested Tab or Subview | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 46 | `/me/chat/groups` | Video Call | Chat | 5. Nested Tab or Subview | perm:`view` | 18 | Skeleton / Animated <EmptyState> / Error UI + Toast |
| 47 | `/me/dashboard` | Edit Profile | Dashboard | 1. Mobile Full Screen | Authenticated Employee | 8 | Skeleton / Inline empty check / Toast error |
| 48 | `/me/todo` | My Tasks & Deliverables | Todo | 2. Mobile Simplified Screen | Authenticated Employee | 12 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 49 | `/me/todo/gantt` | My Tasks Gantt Timeline | Todo | 5. Nested Tab or Subview | Authenticated Employee | 12 | Spinner/Loading / Animated <EmptyState> / Toast error |

#### `/me/calendar` — My Schedules & Calendar
- **Source File:** `CMS/src/app/(workspace)/me/calendar/page.tsx` (8 lines) · **Dependencies:** `components/calendar/unified-calendar-app.tsx`, `components/calendar/organization-member-selector.tsx`
- **Navigation Group:** Overview → Calendar (Direct Sidebar Item)
- **Purpose:** Employee Overview screen (My Schedules & Calendar) that supports creation/editing forms.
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

#### `/me/chat` — Video Call
- **Source File:** `CMS/src/app/(workspace)/me/chat/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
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

#### `/me/chat/calls` — Video Call
- **Source File:** `CMS/src/app/(workspace)/me/chat/calls/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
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

#### `/me/chat/contacts` — Video Call
- **Source File:** `CMS/src/app/(workspace)/me/chat/contacts/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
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

#### `/me/chat/groups` — Video Call
- **Source File:** `CMS/src/app/(workspace)/me/chat/groups/page.tsx` (9 lines) · **Dependencies:** `components/chat/unified-chat-app.tsx`, `components/chat/multi-participant-meeting-dialog.tsx`, `components/chat/whatsapp-attachments-grid.tsx`, `components/chat/chat-power-tools.tsx`, `components/chat/chat-preferences-popover.tsx`, `components/chat/location-picker-dialog.tsx`, `components/chat/location-message-card.tsx`, `components/calling/adaptive-video-grid.tsx`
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

#### `/me/dashboard` — Edit Profile
- **Source File:** `CMS/src/app/(workspace)/me/dashboard/page.tsx` (984 lines) · **Dependencies:** `components/dashboard/organization-announcements-widget.tsx`, `components/masterhrms-widgets/me-widgets-deck.tsx`, `components/masterhrms-widgets/primitives.tsx`, `components/masterhrms-widgets/me/attendance-rings.tsx`, `components/masterhrms-widgets/me/next-payroll.tsx`, `components/masterhrms-widgets/hr/whos-out.tsx`, `components/masterhrms-widgets/hr/onboarding.tsx`, `components/masterhrms-widgets/types.ts`
- **Navigation Group:** Overview → Dashboard (Direct Sidebar Item)
- **Purpose:** No recent notifications.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Animated Decks (@/components/masterhrms-widgets/me-widgets-deck); Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** ApexChart, MeMasterHrmsWidgetsDeck
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** Details, View all, Schedule, All Projects, Open Todo, Career, setApplyLeaveOpen(false)}> Cancel, handleOpenAnnouncement(ann)} >, setSelectedAnn(null)}> Close
- **Forms & Inputs:** Leave Type, From Date, To Date, Reason
- **Modals / Dialogs & Tabs:** **Modals:** Apply for Leave · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/dashboard`; `POST /api/v1/me/attendance/check-in`; `POST /api/v1/me/attendance/check-out`; `POST /api/v1/me/leave/applications`; `GET /api/v1/hr/organization/announcements` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/announcements/:param/view` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/announcements/:param/acknowledge` `[CHECK/UNMATCHED]`; `GET /api/v1/me/dashboard/masterhrms-widgets`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/todo` — My Tasks & Deliverables
- **Source File:** `CMS/src/app/(workspace)/me/todo/page.tsx` (9 lines) · **Dependencies:** `components/todo/unified-todo-app.tsx`
- **Navigation Group:** Overview → Todo (Direct Sidebar Item)
- **Purpose:** Authorized workspace tasks
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Total Deliverables, Pending Actions, Completed, High Priority / Urgent
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Clear all ( ), Retry, Add, setEditingCatId(null)} > Cancel, onOpenChange(false)}> Close, handleOpenEdit(selectedTodo)} >, setSelectedTodo(null)} >, handleDeleteSubtask(item.id)} >, setSelectedTodo(null)} > Close Panel, setGanttWindowOffset(0)} > Today
- **Forms & Inputs:** New Category, Available Categories, Task Title, Description, Priority, Category Tag, Assignees, Start Date (Gantt), Due Date (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Task Details · **Tabs:** None
- **API Endpoints:** `POST /api/v1/todos/categories`; `PUT /api/v1/todos/categories/:param`; `DELETE /api/v1/todos/categories/:param`; `GET /api/v1/todos?includeAssigned`; `GET /api/v1/todos/assignees`; `GET /api/v1/todos/categories`; `POST /api/v1/todos`; `PUT /api/v1/todos/:param`; `DELETE /api/v1/todos/:param`; `PATCH /api/v1/todos/:param/checklist/:param`; `DELETE /api/v1/todos/:param/checklist/:param`; `POST /api/v1/todos/:param/comments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/todo/gantt` — My Tasks Gantt Timeline
- **Source File:** `CMS/src/app/(workspace)/me/todo/gantt/page.tsx` (8 lines) · **Dependencies:** `components/todo/unified-todo-app.tsx`
- **Navigation Group:** Overview → Todo (Sub-route / Deep Link)
- **Purpose:** Authorized workspace tasks
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Total Deliverables, Pending Actions, Completed, High Priority / Urgent
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range
- **Buttons & Actions:** Clear all ( ), Retry, Add, setEditingCatId(null)} > Cancel, onOpenChange(false)}> Close, handleOpenEdit(selectedTodo)} >, setSelectedTodo(null)} >, handleDeleteSubtask(item.id)} >, setSelectedTodo(null)} > Close Panel, setGanttWindowOffset(0)} > Today
- **Forms & Inputs:** New Category, Available Categories, Task Title, Description, Priority, Category Tag, Assignees, Start Date (Gantt), Due Date (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Task Details · **Tabs:** None
- **API Endpoints:** `POST /api/v1/todos/categories`; `PUT /api/v1/todos/categories/:param`; `DELETE /api/v1/todos/categories/:param`; `GET /api/v1/todos?includeAssigned`; `GET /api/v1/todos/assignees`; `GET /api/v1/todos/categories`; `POST /api/v1/todos`; `PUT /api/v1/todos/:param`; `DELETE /api/v1/todos/:param`; `PATCH /api/v1/todos/:param/checklist/:param`; `DELETE /api/v1/todos/:param/checklist/:param`; `POST /api/v1/todos/:param/comments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

### Section: Talent & Growth (31 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 50 | `/me/career-skills` | My Skills & Career Readiness | My Skills & Career | 8. Add-on Restricted | addon:`succession-skills` | 1 | Spinner/Loading / Inline empty check / Minimal |
| 51 | `/me/engagement` | Engagement, Social Wall & Peer Kudos | Engagement & Peer Kudos | 8. Add-on Restricted | addon:`engagement-suite` | 7 | Spinner/Loading / Inline empty check / Toast error |
| 52 | `/me/lifecycle` | Honours & Recognition | Employee Lifecycle | 2. Mobile Simplified Screen | Authenticated Employee | 4 | Skeleton / Inline empty check / Minimal |
| 53 | `/me/lifecycle/awards` | Awards | Employee Lifecycle | 9. Route Alias or Redirect | Authenticated Employee | 0 | Spinner/Loading / None / Minimal |
| 54 | `/me/lifecycle/complaints` | Complaints | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 55 | `/me/lifecycle/exit` | Exit Clearance & Offboarding Status | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / None / Minimal |
| 56 | `/me/lifecycle/promotions` | Promotions | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 57 | `/me/lifecycle/resignation` | Resignations | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 58 | `/me/lifecycle/terminations` | Exit Clearance & Offboarding Status | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / None / Minimal |
| 59 | `/me/lifecycle/transfers` | Employee Transfers | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 7 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 60 | `/me/lifecycle/trips` | Trips | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 61 | `/me/lifecycle/warnings` | Warnings | Employee Lifecycle | 5. Nested Tab or Subview | Authenticated Employee | 6 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 62 | `/me/performance` | My Goals & OKR Check-ins | Performance Management | 3. Mobile Read-only Screen | Authenticated Employee | 2 | Skeleton / Inline empty check / Minimal |
| 63 | `/me/performance/appraisals` | My Appraisals & 360° Reviews | Performance Management | 8. Add-on Restricted | addon:`appraisal-cycles` | 8 | Spinner/Loading / Inline empty check / Toast error |
| 64 | `/me/performance/cycles` | Appraisal Cycles & Schedule | Performance Management | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 65 | `/me/performance/goals` | Employee Goals | Performance Management | 5. Nested Tab or Subview | Authenticated Employee | 6 | Spinner/Loading / Inline empty check / Toast error |
| 66 | `/me/performance/indicators` | Competency Indicators & Rubrics | Performance Management | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 67 | `/me/performance/reviews` | Employee Reviews | Performance Management | 5. Nested Tab or Subview | Authenticated Employee | 5 | Spinner/Loading / Inline empty check / Toast error |
| 68 | `/me/recruitment` | Internal Job Postings | Recruitment | 2. Mobile Simplified Screen | Authenticated Employee | 2 | Skeleton / Inline empty check / Minimal |
| 69 | `/me/recruitment/assessments` | Candidate Assessments & Technical Reviews | Recruitment | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Animated <EmptyState> / Minimal |
| 70 | `/me/recruitment/career` | My Career & Referrals Tracker | Recruitment | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 71 | `/me/recruitment/interview-rounds` | Interview Rounds & Evaluation Stages | Recruitment | 6. Desktop-only Configuration | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 72 | `/me/recruitment/interviews` | My Interview Panels & Evaluations | Recruitment | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 73 | `/me/recruitment/job-locations` | Office & Work Locations | Recruitment | 6. Desktop-only Configuration | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 74 | `/me/recruitment/job-postings` | Job Postings | Recruitment | 5. Nested Tab or Subview | Authenticated Employee | 3 | Skeleton / Inline empty check / Toast error |
| 75 | `/me/recruitment/onboarding` | My Onboarding & Buddy Responsibilities | Recruitment | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 76 | `/me/training` | My Enrolled Trainings | Training & Development | 2. Mobile Simplified Screen | Authenticated Employee | 1 | Skeleton / Inline empty check / Minimal |
| 77 | `/me/training/certifications` | My Certifications & Badges | Training & Development | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Animated <EmptyState> / Minimal |
| 78 | `/me/training/programs` | Training Programs | Training & Development | 5. Nested Tab or Subview | Authenticated Employee | 5 | Spinner/Loading / Inline empty check / Toast error |
| 79 | `/me/training/sessions` | Training Sessions | Training & Development | 5. Nested Tab or Subview | Authenticated Employee | 4 | Spinner/Loading / Inline empty check / Toast error |
| 80 | `/me/training/trainings` | Employee Trainings | Training & Development | 5. Nested Tab or Subview | Authenticated Employee | 5 | Spinner/Loading / Inline empty check / Toast error |

#### `/me/career-skills` — My Skills & Career Readiness
- **Source File:** `CMS/src/app/(workspace)/me/career-skills/page.tsx` (93 lines)
- **Navigation Group:** Talent & Growth → My Skills & Career (Direct Sidebar Item)
- **Purpose:** Track your assessed competencies, targeted upskilling gaps, and leadership succession growth pathways.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** My Assessed Skills, Succession Career Pathways
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Browse LMS Courses, Open Marketplace
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/career-skills/my-profile`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `succession-skills` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/engagement` — Engagement, Social Wall & Peer Kudos
- **Source File:** `CMS/src/app/(workspace)/me/engagement/page.tsx` (568 lines)
- **Navigation Group:** Talent & Growth → Engagement & Peer Kudos (Direct Sidebar Item)
- **Purpose:** Celebrate colleagues, share peer kudos points, answer anonymous pulse surveys, vote in company polls, and redeem rewards.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Birthdays &amp; Anniversaries, Open Anonymous Pulse Surveys, Active Company Polls, Award Peer Kudos Points, My Redemptions
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Dropdowns(3)
- **Buttons & Actions:** Open Marketplace, setActiveTab(t.id)}>, setActiveSurvey(null)}>Cancel
- **Forms & Inputs:** Recognize Colleague, Points, Core Value, Appreciation Message, Anonymous Suggestion (Optional)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/engagement/hub`; `POST /api/v1/me/engagement/wall`; `POST /api/v1/me/engagement/wall/:param/like`; `POST /api/v1/me/engagement/polls/:param/vote`; `POST /api/v1/me/engagement/surveys/:param/respond`; `POST /api/v1/me/engagement/kudos`; `POST /api/v1/me/engagement/rewards/:param/redeem`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `engagement-suite` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/lifecycle` — Honours & Recognition
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/page.tsx` (305 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Track recognition honours, promotions, official travel requests, notices, and career milestones.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Business Travel, Exit Tracker, View Awards, Manage Trips
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/lifecycle/awards`; `GET /api/v1/me/lifecycle/promotions`; `GET /api/v1/me/lifecycle/warnings`; `GET /api/v1/me/lifecycle/trips`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/lifecycle/awards` — Awards
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/awards/page.tsx` (14 lines)
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Route alias/redirect to `/me/awards`.
- **Mobile Classification:** **9. Route Alias or Redirect** → Redirects/Aliases to `/me/awards`
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/lifecycle/complaints` — Complaints
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/complaints/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/lifecycle/complaints/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/lifecycle/exit` — Exit Clearance & Offboarding Status
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/exit/page.tsx` (115 lines)
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Direct Sidebar Item)
- **Purpose:** Monitor departmental sign-offs, asset handovers, exit interview scheduling, and final settlement preparation.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Exit Offboarding Status
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/lifecycle/exit`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/lifecycle/promotions` — Promotions
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/promotions/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/lifecycle/promotions/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/lifecycle/resignation` — Resignations
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/resignation/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/lifecycle/resignations/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/lifecycle/terminations` — Exit Clearance & Offboarding Status
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/terminations/page.tsx` (8 lines) · **Dependencies:** `app/(workspace)/me/lifecycle/exit/page.tsx`
- **Navigation Group:** Talent & Growth → Employee Lifecycle (Sub-route / Deep Link)
- **Purpose:** Monitor departmental sign-offs, asset handovers, exit interview scheduling, and final settlement preparation.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Exit Offboarding Status
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/lifecycle/exit`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/lifecycle/transfers` — Employee Transfers
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/transfers/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/lifecycle/transfers/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/lifecycle/trips` — Trips
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/trips/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/lifecycle/trips/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/lifecycle/warnings` — Warnings
- **Source File:** `CMS/src/app/(workspace)/me/lifecycle/warnings/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/lifecycle/warnings/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/performance` — My Goals & OKR Check-ins
- **Source File:** `CMS/src/app/(workspace)/me/performance/page.tsx` (282 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Track assigned OKRs, log progress check-ins, submit self-assessments, and inspect finalized ratings.
- **Mobile Classification:** **3. Mobile Read-only Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Review Cycle, Self Score, Final Rating, Status) · **Charts:** BarChart
- **Filters & Search:** None
- **Buttons & Actions:** Update OKRs, Log Check-In, Open Reviews
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/performance/goals`; `GET /api/v1/me/performance/reviews`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/performance/appraisals` — My Appraisals & 360° Reviews
- **Source File:** `CMS/src/app/(workspace)/me/performance/appraisals/page.tsx` (1091 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Complete self-evaluations, nominate and respond to anonymous 360° peers, review direct reports, and exchange continuous feedback.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** 360° Peer Feedback Inbox, Direct &amp; Skip-Level Team Evaluations
- **Tables / Lists & Charts:** Data Table (Colleague, Cycle, Relationship, Status, Action, Employee, Cycle &amp; Role, Self / Peer (+2 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(5)
- **Buttons & Actions:** setSendFbOpen(true)}> Give Feedback, Open Marketplace, setSelfTarget(null)}>Cancel, selfReviewMut.mutate()}>, setNominateTarget(null)}>Cancel, setAckTarget(null)}>Cancel, acknowledgeMut.mutate()}>, setPeerFbTarget(null)}>Cancel, submitPeerFbMut.mutate()}>, setTeamTarget(null)}>Cancel (+2 more)
- **Forms & Inputs:** Self Rating (1.0 – 5.0), Key Achievements (one per line), Self-Reflection &amp; Growth Goals, Working Relationship, Optional Acknowledgement Remarks, Collaboration &amp; Impact Rating (1–5), Key Strengths, Areas for Growth, Performance Score (1.0 – 5.0), 9-Box Potential Rating (+4 more)
- **Modals / Dialogs & Tabs:** **Modals:** Nominate 360° Peer Reviewers, Acknowledge Published Appraisal, Send Continuous Feedback · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/appraisals/my-overview`; `POST /api/v1/me/appraisals/participants/:param/self-review`; `POST /api/v1/me/appraisals/participants/:param/peers`; `POST /api/v1/me/appraisals/participants/:param/acknowledge`; `POST /api/v1/me/appraisals/peer-feedback/:param/submit`; `POST /api/v1/me/appraisals/participants/:param/skip-review`; `POST /api/v1/me/appraisals/participants/:param/manager-review`; `POST /api/v1/me/appraisals/continuous-feedback`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `appraisal-cycles` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/performance/cycles` — Appraisal Cycles & Schedule
- **Source File:** `CMS/src/app/(workspace)/me/performance/cycles/page.tsx` (95 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** View corporate performance review windows, self-assessment deadlines, and manager evaluation schedules.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Active Cycles, Total Cycles, Performance Review Windows
- **Tables / Lists & Charts:** Data Table (Cycle Name, Frequency, Start Date, End Date, Self Review Deadline, Status) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/cycles`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/performance/goals` — Employee Goals
- **Source File:** `CMS/src/app/(workspace)/me/performance/goals/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/performance/goals/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/performance/indicators` — Competency Indicators & Rubrics
- **Source File:** `CMS/src/app/(workspace)/me/performance/indicators/page.tsx` (80 lines)
- **Navigation Group:** Talent & Growth → Performance Management (Direct Sidebar Item)
- **Purpose:** Review performance measurement indicators, grading criteria, and competency expectations for your role.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Evaluation Indicators Catalog
- **Tables / Lists & Charts:** Data Table (Indicator Name, Category, Department, Scale, Description) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/performance/indicators`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/performance/reviews` — Employee Reviews
- **Source File:** `CMS/src/app/(workspace)/me/performance/reviews/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/performance/reviews/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/recruitment` — Internal Job Postings
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/page.tsx` (296 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Explore open internal positions, refer candidates, and manage your assigned interview panels.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Position, Department, Openings, Status) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** My Interviews, Open Interviews
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/recruitment/job-postings`; `GET /api/v1/me/recruitment/interviews`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/recruitment/assessments` — Candidate Assessments & Technical Reviews
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/assessments/page.tsx` (97 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Review candidate coding submissions and objective test scores assigned to your evaluation queue.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Assigned Candidate Assessments
- **Tables / Lists & Charts:** Data Table (Candidate, Assessment Test, Score, Result, Status) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/recruitment/assessments`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Minimal | Success: Read-only/None

#### `/me/recruitment/career` — My Career & Referrals Tracker
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/career/page.tsx` (215 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Submit candidates from your network and track their recruitment milestones.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Submitted Referrals, Successful Hires, Under Review, My Referrals History
- **Tables / Lists & Charts:** Data Table (Candidate Name, Email, Position, Date Referred, Status) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** setIsSubmitOpen(false)}> Cancel, submitMutation.mutate(referralData)} >
- **Forms & Inputs:** Target Job Title, Candidate Full Name, Candidate Email, Phone Number
- **Modals / Dialogs & Tabs:** **Modals:** Refer a Colleague · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/recruitment/career`; `POST /api/v1/hr/recruitment/referrals`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/recruitment/interview-rounds` — Interview Rounds & Evaluation Stages
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/interview-rounds/page.tsx` (75 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Review standardized recruitment stages, evaluation rubrics, and interviewer scorecards used across candidate pipelines.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard Evaluation Stages
- **Tables / Lists & Charts:** Data Table (Stage / Round Name, Sequence, Focus Area, Scorecard Template) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/recruitment/interview-rounds`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/recruitment/interviews` — My Interview Panels & Evaluations
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/interviews/page.tsx` (218 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Candidate interviews where you are assigned as an interviewer. Access meeting links and submit structured evaluations.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Assigned Interview Sessions
- **Tables / Lists & Charts:** Data Table (Candidate, Position / Requisition, Round, Schedule, Status, Actions) · **Charts:** None
- **Filters & Search:** Dropdowns(1)
- **Buttons & Actions:** setSelectedInterview(null)}> Cancel
- **Forms & Inputs:** Hiring Recommendation, Written Assessment & Observations
- **Modals / Dialogs & Tabs:** **Modals:** Submit Interview Scorecard · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/recruitment/interviews`; `POST /api/v1/hr/recruitment/interviews/:param/scorecard`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/recruitment/job-locations` — Office & Work Locations
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/job-locations/page.tsx` (73 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Sub-route / Deep Link)
- **Purpose:** Explore corporate offices, operating hubs, and branch locations eligible for internal mobility and transfers.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Company Operating Locations
- **Tables / Lists & Charts:** Data Table (Location Name, City / Region, Country, Type) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/recruitment/job-postings` — Job Postings
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/job-postings/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/recruitment/job-postings/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/recruitment/onboarding` — My Onboarding & Buddy Responsibilities
- **Source File:** `CMS/src/app/(workspace)/me/recruitment/onboarding/page.tsx` (120 lines)
- **Navigation Group:** Talent & Growth → Recruitment (Direct Sidebar Item)
- **Purpose:** Assigned pre-boarding checklist actions for incoming new team members.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Assigned Onboarding Action Items
- **Tables / Lists & Charts:** Data Table (Incoming Joiner, Task Title, Category, Status, Actions) · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/recruitment/onboarding`; `PUT /api/v1/hr/recruitment/candidate-onboarding/:param/tasks/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/training` — My Enrolled Trainings
- **Source File:** `CMS/src/app/(workspace)/me/training/page.tsx` (219 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Talent & Growth → Training & Development (Direct Sidebar Item)
- **Purpose:** Upskill with assigned corporate training programs, live sessions, and verified certifications.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Open My Courses, View Sessions, Browse Programs
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/training/trainings`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/training/certifications` — My Certifications & Badges
- **Source File:** `CMS/src/app/(workspace)/me/training/certifications/page.tsx` (318 lines)
- **Navigation Group:** Talent & Growth → Training & Development (Sub-route / Deep Link)
- **Purpose:** View your earned professional credentials, verified skills badges, course scores, and certificate previews.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Certificate ID, Course / Skill, Issue Date, Valid Until, Score, Status, Certificate) · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** My Courses, setViewCertItem(null)}> Close Preview
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/training/certifications`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Minimal | Success: Read-only/None

#### `/me/training/programs` — Training Programs
- **Source File:** `CMS/src/app/(workspace)/me/training/programs/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/training/programs/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/training/sessions` — Training Sessions
- **Source File:** `CMS/src/app/(workspace)/me/training/sessions/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/training/sessions/page.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/training/trainings` — Employee Trainings
- **Source File:** `CMS/src/app/(workspace)/me/training/trainings/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/training/employee-trainings/page.tsx`, `components/hr/lifecycle-document-field.tsx`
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
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

### Section: Workspace Management (21 pages)

| # | Route | Page Name | Parent Group | Classification | Add-on / Perm | APIs (Count) | States (Load / Empty / Err) |
|---:|---|---|---|---|---|---:|---|
| 81 | `/me/attendance` | Smart Selfie & Field Punch | Attendance | 1. Mobile Full Screen | Authenticated Employee | 9 | Skeleton / Inline empty check / Toast error |
| 82 | `/me/attendance/daily-report` | My Daily Work Report | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 83 | `/me/attendance/policies` | Attendance Policies | Attendance | 6. Desktop-only Configuration | Authenticated Employee | 7 | Spinner/Loading / Inline empty check / Toast error |
| 84 | `/me/attendance/records` | Attendance Records | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 0 | None/Static / None / Minimal |
| 85 | `/me/attendance/regularizations` | My Regularization Requests | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 86 | `/me/attendance/requests` | Attendance Requests | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 87 | `/me/attendance/shift-swaps` | My Shift Swaps | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 4 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 88 | `/me/attendance/shifts` | Shift Schedule & Templates | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 10 | Skeleton / Inline empty check / Toast error |
| 89 | `/me/attendance/smart` | Smart Selfie Punch & Field Force Visits | Attendance | 8. Add-on Restricted | addon:`smart-attendance` | 6 | Spinner/Loading / Inline empty check / Toast error |
| 90 | `/me/attendance/timesheet` | My Timesheet | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 91 | `/me/attendance/wfh` | My WFH Requests | Attendance | 5. Nested Tab or Subview | Authenticated Employee | 2 | Spinner/Loading / Inline empty check / Toast error |
| 92 | `/me/employees` | Employees Directory | Employee | 2. Mobile Simplified Screen | Authenticated Employee | 8 | Skeleton / Inline empty check / Error UI + Toast |
| 93 | `/me/leave` | Leave Applications | Leave Management | 1. Mobile Full Screen | Authenticated Employee | 3 | Skeleton / Inline empty check / Toast error |
| 94 | `/me/leave/applications` | My Leave Applications | Leave Management | 5. Nested Tab or Subview | Authenticated Employee | 7 | Spinner/Loading / Inline empty check / Toast error |
| 95 | `/me/leave/balance` | My Leave Balance | Leave Management | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 96 | `/me/leave/encashment-compoff` | Leave Encashment &amp; Comp-Off | Leave Management | 5. Nested Tab or Subview | Authenticated Employee | 11 | Spinner/Loading / Animated <EmptyState> / Toast error |
| 97 | `/me/leave/policies` | Leave Policies | Leave Management | 6. Desktop-only Configuration | Authenticated Employee | 7 | Spinner/Loading / Inline empty check / Toast error |
| 98 | `/me/leave/team-calendar` | Team Absence Calendar | Leave Management | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |
| 99 | `/me/organization/announcements` | Events & Announcements | Organization Structure | 5. Nested Tab or Subview | Authenticated Employee | 9 | Skeleton / Animated <EmptyState> / Toast error |
| 100 | `/me/organization/holidays` | Holidays | Organization Structure | 5. Nested Tab or Subview | Authenticated Employee | 3 | Spinner/Loading / Inline empty check / Error UI + Toast |
| 101 | `/me/organization/structure` | Organization Chart | Organization Structure | 5. Nested Tab or Subview | Authenticated Employee | 1 | Spinner/Loading / Inline empty check / Minimal |

#### `/me/attendance` — Smart Selfie & Field Punch
- **Source File:** `CMS/src/app/(workspace)/me/attendance/page.tsx` (872 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Daily check-in/out timer, attendance history, monthly calendar view, and miss-punch correction requests.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Date, Check In, Check Out, Total Hours, Status, Correction, Proposed In / Out, Reason) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Full History, setVerifyDialog(null)}> Cancel, setCorrectionOpen(false)}> Cancel
- **Forms & Inputs:** Attendance Date, Proposed Check-In, Proposed Check-Out, Reason
- **Modals / Dialogs & Tabs:** **Modals:** Request Attendance Correction · **Tabs:** None
- **API Endpoints:** `GET /api/v1/figma-suite/me/break`; `POST /api/v1/figma-suite/me/break/end`; `POST /api/v1/figma-suite/me/break/start`; `GET /api/v1/me/dashboard`; `GET /api/v1/me/attendance/records`; `GET /api/v1/me/attendance/regularizations`; `POST /api/v1/me/attendance/check-in`; `POST /api/v1/me/attendance/check-out`; `POST /api/v1/me/attendance/regularizations`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/daily-report` — My Daily Work Report
- **Source File:** `CMS/src/app/(workspace)/me/attendance/daily-report/page.tsx` (423 lines)
- **Navigation Group:** Workspace Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Log today
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Log Today's Work Report, Past Daily Reports
- **Tables / Lists & Charts:** Data Table (Dynamic columns) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** setSelectedReport(null)}> Close
- **Forms & Inputs:** Report Date, Hours Worked, Tasks Completed, Blockers / Roadblocks (Optional), Plan for Tomorrow
- **Modals / Dialogs & Tabs:** **Modals:** Daily Report Details · **Tabs:** None
- **API Endpoints:** `GET /api/v1/attendance/my-daily-reports`; `POST /api/v1/attendance/daily-report`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/policies` — Attendance Policies
- **Source File:** `CMS/src/app/(workspace)/me/attendance/policies/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/attendance/policies/page.tsx`
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Manage attendance rules and policies for your organization.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Status
- **Buttons & Actions:** Add Attendance Policy, setViewPolicy(policy)} >, openEdit(policy)} >, setDeleteTarget(policy)} >, setPage(page - 1)} > &laquo; Previous, = totalPages} onClick= > Next &raquo;, setFormOpen(false)}> Cancel, Save, setViewPolicy(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Attendance Policy · **Tabs:** None
- **API Endpoints:** `GET /api/v1/v1/hr/attendance/policies`; `GET /api/v1/figma-suite/attendance/locations`; `PUT /api/v1/figma-suite/attendance/locations/:param`; `PUT /api/v1/v1/hr/attendance/policies/:param`; `POST /api/v1/v1/hr/attendance/policies`; `PATCH /api/v1/v1/hr/attendance/policies/:param/status`; `DELETE /api/v1/v1/hr/attendance/policies/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/records` — Attendance Records
- **Source File:** `CMS/src/app/(workspace)/me/attendance/records/page.tsx` (8 lines)
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Employee Workspace Management screen (Attendance Records) that renders workspace view.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** None (redirect / static / parent wrapper)
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: None/Static | Empty: None | Error: Minimal | Success: Read-only/None

#### `/me/attendance/regularizations` — My Regularization Requests
- **Source File:** `CMS/src/app/(workspace)/me/attendance/regularizations/page.tsx` (236 lines)
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Submit punch adjustment requests for missed biometric scans or outdoor duties.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Regularization History
- **Tables / Lists & Charts:** Data Table (Attendance Date, Proposed In / Out, Reason, Status, Reviewer Notes, Submitted On) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** refetch()} disabled= > Refresh, setModalOpen(false)}> Cancel
- **Forms & Inputs:** Attendance Date, Proposed Check-In, Proposed Check-Out, Reason for Regularization
- **Modals / Dialogs & Tabs:** **Modals:** Request Attendance Regularization · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/attendance/regularizations`; `POST /api/v1/me/attendance/regularizations`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/requests` — Attendance Requests
- **Source File:** `CMS/src/app/(workspace)/me/attendance/requests/page.tsx` (335 lines)
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Submit and track your Overtime and Work From Home (WFH) requests.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** My Overtime Applications, My WFH Applications
- **Tables / Lists & Charts:** Data Table (Overtime Date, Hours Claimed, Reason, Status, Reviewed By, Dates, Submitted Date) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** refetch()} disabled= > Refresh, setModalOpen(false)}> Cancel, Submit Request
- **Forms & Inputs:** Date, Hours, From Date, To Date, Reason
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** Overtime Requests, Work From Home (WFH)
- **API Endpoints:** `GET /api/v1/me/attendance/requests`; `POST /api/v1/me/attendance/requests`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/shift-swaps` — My Shift Swaps
- **Source File:** `CMS/src/app/(workspace)/me/attendance/shift-swaps/page.tsx` (548 lines)
- **Navigation Group:** Workspace Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Exchange scheduled work shifts with peers, manage incoming cover requests, and track supervisor authorizations.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Requesting Colleague, Shift Date to Cover, Colleague Reason, Status, Your Action, Substitute Colleague, Shift Date, Your Reason (+1 more)) · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range
- **Buttons & Actions:** My Shifts, setIsAddModalOpen(false)}> Cancel, Send Swap Request
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/shifts/swaps`; `GET /api/v1/me/employees?limit`; `PUT /api/v1/shifts/swaps/:param/peer-action`; `POST /api/v1/shifts/swaps`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/shifts` — Shift Schedule & Templates
- **Source File:** `CMS/src/app/(workspace)/me/attendance/shifts/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/attendance/shifts/page.tsx`, `components/humanizen/hz-ui.tsx`, `components/humanizen/hz-shift-planner.tsx`
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Define shift timings, break windows, grace periods, night schedules, and manage swap requests.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Hours) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range, Status
- **Buttons & Actions:** Add Shift, Filters, setViewShift(shift)} >, openEdit(shift)} >, setDeleteTarget(shift)} >, setPage(page - 1)} > &laquo; Previous, = totalPages} onClick= > Next &raquo;, setFormOpen(false)}> Cancel, Save, setViewShift(null)}> Close (+2 more)
- **Forms & Inputs:** Description, Break Start Time, Break End Time
- **Modals / Dialogs & Tabs:** **Modals:** Delete Shift, Assign Employee to Open Shift · **Tabs:** None
- **API Endpoints:** `GET /api/v1/v1/hr/attendance/shifts`; `PUT /api/v1/v1/hr/attendance/shifts/:param`; `POST /api/v1/v1/hr/attendance/shifts`; `PATCH /api/v1/v1/hr/attendance/shifts/:param/status`; `DELETE /api/v1/v1/hr/attendance/shifts/:param`; `GET /api/v1/hr/employees`; `GET /api/v1/shifts/roster`; `POST /api/v1/shifts/roster/assign`; `POST /api/v1/shifts/roster/bulk-assign`; `POST /api/v1/figma-suite/shifts/templates`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/smart` — Smart Selfie Punch & Field Force Visits
- **Source File:** `CMS/src/app/(workspace)/me/attendance/smart/page.tsx` (431 lines)
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Verify your daily attendance with selfie face matching & branch geofence, queue offline punches, and log GPS client site visits.
- **Mobile Classification:** **8. Add-on Restricted**
- **Widgets & Cards:** Selfie &amp; Geofence Punch, Field Force Customer Visit Tracker
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** None
- **Buttons & Actions:** Open Marketplace, Webcam, Capture Selfie, Lock GPS, enrollMut.mutate()}> Enroll Face Baseline
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/smart-attendance/my-status`; `POST /api/v1/me/smart-attendance/enroll-face`; `POST /api/v1/me/smart-attendance/punch`; `POST /api/v1/me/smart-attendance/offline-sync`; `POST /api/v1/me/smart-attendance/field-visits/check-in`; `POST /api/v1/me/smart-attendance/field-visits/:param/check-out`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** `smart-attendance` · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/timesheet` — My Timesheet
- **Source File:** `CMS/src/app/(workspace)/me/attendance/timesheet/page.tsx` (202 lines)
- **Navigation Group:** Workspace Management → Attendance (Direct Sidebar Item)
- **Purpose:** Submit your daily worked hours, task descriptions, and project work for manager signoff.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Logged Timesheet Entries
- **Tables / Lists & Charts:** Data Table (Date, Hours, Description, Status, Reviewed By) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** setModalOpen(true)}> Log Hours, refetch()} disabled= > Refresh, setModalOpen(false)}> Cancel
- **Forms & Inputs:** Date, Hours Worked, Task Description
- **Modals / Dialogs & Tabs:** **Modals:** Log Daily Timesheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/attendance/timesheets`; `POST /api/v1/me/attendance/timesheets`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/attendance/wfh` — My WFH Requests
- **Source File:** `CMS/src/app/(workspace)/me/attendance/wfh/page.tsx` (392 lines)
- **Navigation Group:** Workspace Management → Attendance (Sub-route / Deep Link)
- **Purpose:** Submit remote work applications, manage planned remote schedules, and track manager approval statuses.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (From Date, To Date, Duration, Reason / Objectives, Status, Remarks) · **Charts:** None
- **Filters & Search:** Dropdowns(1), Date/Range, Status
- **Buttons & Actions:** Attendance Log, setAddOpen(false)}> Cancel, Submit Application
- **Forms & Inputs:** Interactive inputs
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/wfh`; `POST /api/v1/wfh`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/employees` — Employees Directory
- **Source File:** `CMS/src/app/(workspace)/me/employees/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/employees/page.tsx`, `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workspace Management → Employee (Direct Sidebar Item)
- **Purpose:** Search, filter, import, export, and manage employee records across all branches and departments.
- **Mobile Classification:** **2. Mobile Simplified Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Employee ID, Department, Designation, Type, Branch, Status, Joined, Login (+1 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Department
- **Buttons & Actions:** Reset, View, Clear, Deactivate Selected, Reset Filters, handleOpenPasswordModal(emp)} >, setDeleteTargetEmployee(emp)} >, Cancel
- **Forms & Inputs:** Employee Type (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Deactivate Selected Employees · **Tabs:** None
- **API Endpoints:** `POST /api/v1/hr/employees/:param/password`; `POST /api/v1/hr/employees/:param/toggle-account-status`; `DELETE /api/v1/employees/:param`; `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/designations` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/employees/bulk-status`; `POST /api/v1/hr/employees/bulk-delete`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/me/leave` — Leave Applications
- **Source File:** `CMS/src/app/(workspace)/me/leave/page.tsx` (423 lines) · **Dependencies:** `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workspace Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Check live paid balances, submit new time-off requests, and track manager approvals.
- **Mobile Classification:** **1. Mobile Full Screen**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Leave Type, Dates, Days, Reason, Status) · **Charts:** PieChart
- **Filters & Search:** Dropdowns(1), Date/Range, Status
- **Buttons & Actions:** Team Calendar, Full Ledger, setApplyOpen(false)}>Cancel
- **Forms & Inputs:** Leave Type, From Date, To Date, Reason
- **Modals / Dialogs & Tabs:** **Modals:** Request Time Off · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/leave/applications`; `GET /api/v1/me/leave/balance`; `POST /api/v1/me/leave/applications`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/leave/applications` — My Leave Applications
- **Source File:** `CMS/src/app/(workspace)/me/leave/applications/page.tsx` (1122 lines)
- **Navigation Group:** Workspace Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Submit leave requests against live HR leave policies and track real-time approval status.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** My Leave History
- **Tables / Lists & Charts:** Data Table (Leave Type, Dates, Duration, Reason & Attachment, Status & Reviewer, Actions) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(2), Date/Range, Status
- **Buttons & Actions:** Apply for Leave, setModalOpen(false)}> Cancel, setDetailAppId(null)}> Close, setCancelModalOpen(false)}> Back
- **Forms & Inputs:** Leave Type, Start Date, End Date, Reason for Leave, Reason for Cancellation (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Leave Request Details, Withdraw Leave Application · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/leave/applications`; `GET /api/v1/me/leave/catalog`; `POST /api/v1/me/leave/applications/dry-run`; `GET /api/v1/me/leave/applications/:param`; `PUT /api/v1/me/leave/applications/:param`; `POST /api/v1/me/leave/applications`; `POST /api/v1/me/leave/applications/:param/cancel`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/leave/balance` — My Leave Balance
- **Source File:** `CMS/src/app/(workspace)/me/leave/balance/page.tsx` (320 lines)
- **Navigation Group:** Workspace Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Real-time leave entitlements, used days, pending holds, and immutable ledger history.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Effective Date, Leave Category, Operation, Days, Running Balance, Actor, Audit Notes) · **Charts:** None
- **Filters & Search:** Dropdowns(2)
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/leave/balance`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/leave/encashment-compoff` — Leave Encashment &amp; Comp-Off
- **Source File:** `CMS/src/app/(workspace)/me/leave/encashment-compoff/page.tsx` (1537 lines)
- **Navigation Group:** Workspace Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Submit leave encashment and Comp-Off earn requests, monitor available Comp-Off FIFO balance &amp; expiry alerts, and track payroll payout status.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Request Code, Days, Approval &amp; Payroll Status, Actions, Employee, Type, Date, Reason (+2 more)) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(3), Date/Range, Status
- **Buttons & Actions:** Request Comp-Off, Request Encashment, setEncashModalOpen(false)} > Cancel, setCompOffModalOpen(false)} > Cancel, setCancelTarget(null)}> Keep Request, setTeamDecisionTarget(null)} > Close
- **Forms & Inputs:** Eligible Leave Type, Requested Days, Effective Date, Reason, Worked Date, Work Category, Work Justification / Reason, Cancellation Note (incl. File Upload)
- **Modals / Dialogs & Tabs:** **Modals:** Cancel Request · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/leave/encashment-compoff/overview`; `GET /api/v1/me/leave/encashment-compoff`; `GET /api/v1/me/leave/team-encashment-compoff`; `GET /api/v1/me/leave/encashment-compoff/:param`; `POST /api/v1/me/leave/encashment/preview`; `POST /api/v1/me/leave/comp-off/verify`; `PUT /api/v1/me/leave/encashment-compoff/:param`; `POST /api/v1/me/leave/encashment`; `POST /api/v1/me/leave/comp-off`; `POST /api/v1/me/leave/encashment-compoff/:param/cancel`; `POST /api/v1/me/leave/team-encashment-compoff/:param/decide`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast

#### `/me/leave/policies` — Leave Policies
- **Source File:** `CMS/src/app/(workspace)/me/leave/policies/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/leave/policies/page.tsx`
- **Navigation Group:** Workspace Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Configure organization leave rules, eligibility, duration limits, notice periods, and carry-forward caps.
- **Mobile Classification:** **6. Desktop-only Configuration**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(5), Date/Range, Status
- **Buttons & Actions:** Add Leave Policy, setModalOpen(false)}> Cancel, setViewModalPolicy(null)}> Close
- **Forms & Inputs:** Policy Name, Policy Code, Description, Leave Type, Accrual Frequency, Carry Forward, Min Days / App, Max Days / App, Notice (Days), Effective From (+4 more)
- **Modals / Dialogs & Tabs:** **Modals:** Modal/Sheet · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/leave/policies`; `GET /api/v1/hr/leave/types`; `GET /api/v1/me/leave/catalog`; `PUT /api/v1/hr/leave/policies/:param`; `POST /api/v1/hr/leave/policies`; `PATCH /api/v1/hr/leave/policies/:param/status`; `DELETE /api/v1/hr/leave/policies/:param`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Toast error | Success: Toast

#### `/me/leave/team-calendar` — Team Absence Calendar
- **Source File:** `CMS/src/app/(workspace)/me/leave/team-calendar/page.tsx` (209 lines)
- **Navigation Group:** Workspace Management → Leave Management (Direct Sidebar Item)
- **Purpose:** Review approved absences across your team and company holidays.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (Colleague, Department, Leave Type, Dates, Duration) · **Charts:** None
- **Filters & Search:** Date/Range
- **Buttons & Actions:** Previous, Next
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/leave/team-calendar`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

#### `/me/organization/announcements` — Events & Announcements
- **Source File:** `CMS/src/app/(workspace)/me/organization/announcements/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/organization/announcements/page.tsx`, `components/humanizen/hz-ui.tsx`
- **Navigation Group:** Workspace Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Broadcast company news, policy updates, and targeted branch or department notices.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Category, Audience, Attachments) · **Charts:** BarChart
- **Filters & Search:** Search, Dropdowns(4), Date/Range, Department
- **Buttons & Actions:** New Announcement, Filters, openEdit(ann)} >, setAnalyticsTarget(ann)} >, setDeleteTarget(ann)} >, setIsDialogOpen(false)}> Cancel, setViewTarget(null)}> Close, setAnalyticsTarget(null)}> Close, setDeleteTarget(null)}> Cancel
- **Forms & Inputs:** Title, Category, Priority, Start Date, End Date, Announcement Message
- **Modals / Dialogs & Tabs:** **Modals:** Announcement Responses, Delete Announcement · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/departments` `[CHECK/UNMATCHED]`; `GET /api/v1/me/organization/announcements`; `GET /api/v1/hr/organization/announcements` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/announcements/:param/analytics` `[CHECK/UNMATCHED]`; `PUT /api/v1/hr/organization/announcements/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/announcements` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/announcements/:param` `[CHECK/UNMATCHED]`; `POST /api/v1/hr/organization/announcements/:param/acknowledge` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Skeleton | Empty: Animated <EmptyState> | Error: Toast error | Success: Toast + Query Invalidation

#### `/me/organization/holidays` — Holidays
- **Source File:** `CMS/src/app/(workspace)/me/organization/holidays/page.tsx` (6 lines) · **Dependencies:** `app/(workspace)/hr/organization/holidays/page.tsx`
- **Navigation Group:** Workspace Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Manage public and company holidays.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Metric header + table surface
- **Tables / Lists & Charts:** Data Table (#, Category, Branches) · **Charts:** None
- **Filters & Search:** Search, Dropdowns(4), Date/Range
- **Buttons & Actions:** Calendar View, Export iCal, Add Holiday, Filters, setViewTarget(holiday)} >, openEdit(holiday)} >, setDeleteConfirmTarget(holiday)} >, setPage(page - 1)} > &laquo; Previous, = totalPages} onClick= > Next &raquo;, Add to Google Calendar (+2 more)
- **Forms & Inputs:** Holiday Name, Date, Category, Description
- **Modals / Dialogs & Tabs:** **Modals:** Delete Holiday · **Tabs:** None
- **API Endpoints:** `GET /api/v1/hr/organization/branches` `[CHECK/UNMATCHED]`; `GET /api/v1/hr/organization/holiday-types?limit` `[CHECK/UNMATCHED]`; `DELETE /api/v1/hr/organization/holidays/:param` `[CHECK/UNMATCHED]`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Error UI + Toast | Success: Toast + Query Invalidation

#### `/me/organization/structure` — Organization Chart
- **Source File:** `CMS/src/app/(workspace)/me/organization/structure/page.tsx` (171 lines)
- **Navigation Group:** Workspace Management → Organization Structure (Direct Sidebar Item)
- **Purpose:** Explore leadership pathways and company-wide reporting relationships.
- **Mobile Classification:** **5. Nested Tab or Subview**
- **Widgets & Cards:** Standard content cards
- **Tables / Lists & Charts:** No data table · **Charts:** None
- **Filters & Search:** Search
- **Buttons & Actions:** Standard navigation / view
- **Forms & Inputs:** None
- **Modals / Dialogs & Tabs:** **Modals:** None · **Tabs:** None
- **API Endpoints:** `GET /api/v1/me/organization/structure`
- **Access Control:** **Core Module:** `hrms` · **Add-ons:** None (Core) · **Permissions:** Authenticated tenant employee (`requireAuth` + `resolveEmployee`)
- **UI States:** Loading: Spinner/Loading | Empty: Inline empty check | Error: Minimal | Success: Read-only/None

---
*Verification Checksum: 101 / 101 `CMS/src/app/(workspace)/me/**/page.tsx` routes audited directly from source code.*