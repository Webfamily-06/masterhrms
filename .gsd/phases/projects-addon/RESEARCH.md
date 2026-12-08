---
phase: projects-addon
researched_at: 2026-12-04
discovery_level: 3
---

# Phase: Projects Workspace Add-on — Research & Gap Audit

## Objective
Document every screen, widget, interaction, and access-control rule across the 24 design mockups in `public/Project/`, compare them against all existing project/task/todo/gantt pages in `CMS/` and `server/`, audit sidebar menus across all portals (`Tenant`, `HR`, `Employee`, `Client`), and define the exact CRUD RBAC + Tenant-first Add-on registration architecture before implementation.

## Discovery Level
**Level 3** — Deep codebase & multi-screen design audit across 24 UI mockups, Prisma schema, Express routes, Unified Commerce Catalog, Sidebar navigation manifests, and Role Management (`ManageRolesConsole`).

---

## 1. Visual Asset Inventory (`public/Project/` — 24 Mockups)

| Folder | Screenshot Count | Exact Screens Covered | Key Interactive Widgets Observed |
| :--- | :---: | :--- | :--- |
| `public/Project/` | 1 | `Settings - Notification.jpg` | Nested Settings sidebar (`Password`, `Team`, `Plan`, `Notification`), `General Notification` & `Summary notifications` cards with 3-state amber segmented toggle pills (`None` \| `In-App` \| `Email`). |
| `public/Project/Project-view/` | 13 | `Tasks_ Board View.jpg`, `Tasks_ Board View-1.jpg`, `Filter.jpg`, `State Settings.jpg`, `State Settings-1.jpg`, `Create New Task (Empty State).jpg`, `Create New Task (Filled State).jpg`, `List View.jpg`, `Due Date (Calendar Interaction).jpg`, `Priority.jpg`, `State.jpg`, `Tags.jpg`, `Timeline View.jpg` | Left `Projects` sub-sidebar (`Favourites`, `All Projects`, `Company's Stuff`, `Archive Projects`, `Delete Projects`, `+ Create New Project`), 7 diamond tree tabs (`Overview`, `Tasks`, `Discussions`, `Team Members`, `Notifications`, `Files`, `Integrations`), `Kanban` \| `Table View` \| `Timeline View` switcher, `Sort By` & `Filter` popovers, column `⋮` State Settings (`Rename`, `Edit Status`, `Hide This Column`), task cards with key (`A-198`), priority pill, tag pill, cover preview, inline subtasks, progress bar, slide-over Task Drawer (Title, `Assigned to` picker, Calendar+Time `Due Date` picker, `Status`, `Tag`, `Created By`, `Description` `0/200`, `Comments`, `Activities`, `Viewers`, amber `Create Task`), grouped collapsible Table View (`See more >`) with inline `Priority`/`Status`/`Tags (+ Create New Tag)` popovers, hourly Timeline calendar (`Today`/`Week`/`Month`/`Year`, overdue blocks, `Empty Slot`). |
| `public/Project/project-Discussion/` | 2 | `Projects_ Discussions.jpg`, `Projects_ Discussions (Thread Opened).jpg` | Thread search (`⌘1`), author feed cards with clickable links & agenda formatting, emoji reaction pills + `+`, replier avatar stack + `15 replies · last reply 8 days ago`, amber `Open Thread` link expanding nested reply cards and inline `Send Your Message ...` composer. |
| `public/Project/Project-Team/` | 2 | `Projects_ Team Members.jpg`, `Projects_  Add New Team Members.jpg` | Member search (`⌘1`), export download button, amber `+ Add New Member` button, checkbox table (`Name`/email, `Date Added`, `Last Active`, `Date Added`/Access, Edit/Delete actions), right slide-over `Invite Your Members` drawer (`Search`, amber `Send Invite`, `Email Address *`, per-user `Can Edit`/`Can View`/`No Access` dropdowns, `Share Link` + `Copy`, `Waiting for approval` footer with avatar stack). |
| `public/Project/Project - Team/` | 2 | `Projects_ Team Members.jpg`, `Projects_ Team Members-1.jpg` | **Notifications Tab** UI inside a Project (named `Projects_ Team Members*.jpg` in folder): chronological sections (`Earlier this month`, `2023`), notification icon/avatar rows with unread amber dot (`Task Assigned`, `Deadline Reminder`, `Task Completed`, `Urgent: Project Milestone Alert`, `New Comment on Task`, `Overdue Task Alert`, `Team Meeting Tomorrow`), `...` row menu (`Mark as unread`, `Delete`). |
| `public/Project/Project-Files/` | 2 | `Projects_ Files.jpg`, `Projects_ Files Settings.jpg` | `Files List` checkbox table with filetype icon badges (`W`, `X`, `Ps`, `P`, `Ai`, `JPG`, `CSS`), `Date Upload`, `Last Update`, `File Size`, `...` action popover (`Rename File`, `Duplicate File`, `Delete`). |
| `public/Project/Integration/` | 2 | `Projects_ Integrations.jpg`, `Projects_ Integrations-1.jpg` | Grouped integration cards (`Management`: GitHub, ClickUp, Asana, Jira Atlassian, Wrike; `Communications`: Slack, Telegram, WhatsApp) with external link, description, toggle switch; right slide-over `Connecting <App> to <Workspace>` OAuth/scope consent drawer (`Contact`, `Create timeline Events`, `Basic Functionality`, `Cancel` / amber `Connect App`). |

---

## 2. Existing Implementation vs. New Flow — Missing Gaps & Overwrite Strategy

### A. Existing Pages & APIs Audited
1. **`/projects` (`CMS/src/app/(workspace)/projects/page.tsx`)** + **`/project/[id]` (`CMS/src/app/(workspace)/project/[id]/page.tsx`)**
   - *Already Built*: Basic project creation, simple 4-column task Kanban drag-and-drop (`todo`, `in_progress`, `in_review`, `done`), grid view, basic project report view, milestones tab (`ProjectMilestone`), basic notes JSON (`POST /api/projects/:id/notes`), basic file JSON metadata (`POST /api/projects/:id/files`), and `POST /api/projects/:id/generate-invoice`.
   - *Missing Gaps*:
     - **No Projects Left Sub-Sidebar** (no `Search...`, no `Favourites` star pinning, no `Company's Stuff` workspace shortcuts, no `Archive Projects` / `Delete Projects` collapsible views).
     - **No 7-Tab Diamond Tree Workspace Shell** (`All Projects >`, live `Last Update` timestamp, copy link, `+N` avatars, `Overview | Tasks | Discussions | Team Members | Notifications | Files | Integrations`).
     - **Kanban Gaps**: Missing task key (`A-198`), cover thumbnail, inline clickable subtasks inside cards, per-card progress bar, attachment/comment counters, column `⋮` State Settings (`Rename`, `Edit Status`, `Hide This Column`), and `Sort By` / `Filter` drill-down popovers.
     - **Table View Missing**: Grouped collapsible status tables (`To Do`, `In Progress`, `Done`) with `See more >` and inline `Priority`, `Status`, `Tag (+ Create New Tag)` cell popovers.
     - **Timeline View Missing**: Hourly × Weekday (`09:00`–`04:00` × `MON`–`FRI`) calendar grid with `Today`/`Week`/`Month`/`Year`, overdue highlights, and interactive `Empty Slot` creation.
     - **Task Drawer Missing**: Unified slide-over Create/Detail drawer with `Assigned to` member search popover, Calendar+Time `Due Date` picker popover, `Tag`, `Created By`, `Viewers`, segmented `Description (0/200) | Comments | Activities`, and interactive subtasks builder.
     - **Discussions Tab Missing**: Project discussion threads, URL auto-linking, emoji reactions, replier count/avatars, expandable nested reply threads, inline reply bar.
     - **Team Members & Invite Drawer Missing**: Per-project member table with `Can Edit` / `Can View` / `No Access` access levels, shareable invite link copy, pending approval list, and member export.
     - **Project Notifications & Settings Missing**: Project-scoped chronological notification feed (`Mark as unread` / `Delete`) and segmented `Settings - Notification` (`None` / `In-App` / `Email`).
     - **Files Tab Gaps**: Missing `Files List` table UI, filetype icons, `Rename File`, `Duplicate File`, real file download/upload integration.
     - **Integrations Tab Missing**: 8 app connector cards (`GitHub`, `ClickUp`, `Asana`, `Jira`, `Wrike`, `Slack`, `Telegram`, `WhatsApp`) + scope consent drawer.
   - *Strategy*: **Preserve & extend backend DB/APIs non-destructively** (`projects.routes.ts` endpoints `/milestones`, `/generate-invoice`, `/notes` keep working); **Overwrite/Upgrade primary `/projects` and `/addons/projects` UI** with the exact new `ProjectsAddonWorkspace` component from `public/Project/` mockups!
2. **`/tasks` (`CMS/src/app/(workspace)/tasks/page.tsx`)** & **`/task-board` (`CMS/src/app/(workspace)/task-board/page.tsx`)** & **`/apps/taskboard/*` (`classic-taskboard-app.tsx`)**
   - *Already Built*: 3 duplicate standalone task/scrumboard implementations reading `/api/projects/tasks`.
   - *Strategy*: Deep-link `/tasks` and `/task-board` into or render the new unified `ProjectsAddonWorkspace` (`initialTab="tasks"`, `initialView="table"` or `"kanban"`) so users never see mismatched legacy boards; remove redundant sidebar links (`Scrumboard` / duplicate task items).
3. **`/milestones`, `/resource-allocation`, `/project-analytics`, `/project-dashboard`, `/project-report`**
   - *Already Built*: Functional portfolio reports (`Milestones`, `Team Workload`, `Portfolio Analytics`, `Project Dashboard` ApexCharts).
   - *Strategy*: Keep pages/routes functional for analytics/billing & deep links, and surface Milestone/Analytics KPIs inside the **`Overview`** tab of the new Projects Add-on so the main sidebar stays clean and uncluttered.
4. **Todo & Gantt (`HR_TODO_NAV_GROUP` `/hr/todo`, `/hr/todo/gantt`, `EMPLOYEE_TODO_NAV_GROUP` `/me/todo`, `/me/todo/gantt`, `TENANT_TODO_NAV_GROUP` `/tenant/todo`, `/tenant/todo/gantt`, `/apps/todo/*`, `/todo`)**
   - *Already Built*: `UnifiedTodoApp` (`list` & `gantt` personal/HR action items via `/api/todos`).
   - *Strategy*: **Keep** `UnifiedTodoApp` (`Todo` & `Gantt`) in HR/Employee/Tenant Overview/Applications for personal & HR to-do checklists (non-project action items), while removing redundant top-level `To Do` duplicates where `Todo & Tasks` already exists. Project-level Kanban, Table, and Timeline (`Tasks` tab) live cleanly inside `Projects Workspace`.

---

## 3. Sidebar Menu Consolidation Audit (All 4 Portals)

| Portal | Current Project / Task Sidebar Items | Proposed Clean Sidebar State | Net Change |
| :--- | :--- | :--- | :--- |
| **Tenant Admin (`dreams-sidebar.tsx`)** | **Section `8. PROJECTS` (6 links)**: `/projects`, `/tasks`, `/task-board`, `/milestones`, `/resource-allocation`, `/project-analytics` + **`Dashboards -> Project Dashboard`** (`/project-dashboard`) + **`Applications -> To Do`** (`/todo`) | **Replace cluttered 6-link `PROJECTS` list with Add-on Module**:<br/>1. **`Projects Workspace`** (`/addons/projects`) — default visible to Tenant Admin initially!<br/>2. *(Optional collapsible submenu)* **`Notification Settings`** (`/addons/projects/settings/notifications`) & **`Analytics & Milestones`** (`/project-dashboard`).<br/>Keep `/tenant/todo` & `/tenant/todo/gantt` as `Todo & Tasks`; **remove** duplicate `Applications -> To Do` (`/todo`) and redundant flat `/tasks`, `/task-board`. | **-5 duplicate links removed; +1 unified `Projects Workspace` Add-on submenu (default in Tenant)** |
| **HR / Company Workspace (`hr-sidebar.ts`)** | `Applications -> Scrumboard` (**3 links**: `/apps/taskboard/projects-board`, `kanban-board`, `pipeline`) + `Applications -> Todo & Tasks` (`Todo`, `Gantt`). Zero `Projects` entry. | **Remove** superseded `Applications -> Scrumboard` (3 links).<br/>**Keep** `Applications -> Todo & Tasks` (`Todo`, `Gantt`).<br/>**Add** Add-on group **`Projects`** -> **`Projects Workspace`** (`/addons/projects`) + **`Notification Settings`** (`/addons/projects/settings/notifications`), strictly gated by `addonSlug: "projects"` AND `permission: "project.dashboard.view"`. | **-3 Scrumboard links removed; +2 Role-Based Add-on links added** |
| **Employee Portal (`employee-sidebar.ts`)** | `Overview -> Todo & Tasks` (`Todo`, `Gantt`). **Zero** `Projects` pages visible today. | **Keep** `Todo & Tasks` (`Todo`, `Gantt`).<br/>**Add** Role-gated **`Projects`** group (`/me/projects` + `/me/projects/settings/notifications`), strictly gated by `addonSlug: "projects"` AND `permission: "project.dashboard.view"`. **Invisible by default** until role permission is assigned in `/tenant/roles`! | **0 visible initially; +1/+2 pages visible after Role Assignment** |
| **Client Portal (`dreams-sidebar.tsx`)** | `Contracted Projects` (`/projects`) + `Global Task Board` (`/task-board`). | Update `Contracted Projects` to render client-scoped read/comment view; remove separate redundant `Global Task Board` if unified. | **-1 duplicate link** |

---

## 4. Employee Visibility & Role-Based Access Flow (`/tenant/roles`)

### How Employee Pages Become Visible & Behave
1. **Before Role Assignment (Default State)**:
   - `Projects Workspace` (`slug: "projects"`) is **auto-entitled/installed on Tenant** (`CANONICAL_CATALOG_REGISTRY` + `SOVEREIGN_GROWTH_INCLUDED_ADDONS`), so **Tenant Admin** sees and uses it immediately in the Tenant Panel.
   - `Employee` & `HR Manager` default seeded roles do **NOT** include `project.dashboard.view` unless explicitly assigned in **User Management -> Roles (`/tenant/roles`)** (existing `Sales Manager` keeps its seeded `project.*` codes or is configured via `/tenant/roles`).
   - Result: Employee sees **0 project addon pages** initially.
2. **After Tenant Admin Assigns Permissions in `/tenant/roles` (`ManageRolesConsole`)**:
   - Note bug found in `CMS/src/components/roles/manage-roles-console.tsx`: `normalizeModuleLabel("project")` currently returns `"Project"` instead of `"Projects"`, causing a mismatch with `MODULE_TAB_ORDER` (`"Projects"`). Fix `normalizeModuleLabel` so `lower === "project" || lower === "projects"` returns `"Projects"`.
   - When Tenant Admin opens any role -> selects the **Projects** tab -> checks desired CRUD permissions:
     - Checking **`project.dashboard.view`** unlocks **Projects Workspace** in the Employee (`/me/projects`) or HR (`/addons/projects`) sidebar!
     - Each tab & action inside Projects Workspace is dynamically controlled by the role's **CRUD checkboxes** combined with **Per-Project Member Access (`Can Edit`, `Can View`, `No Access`)**:
       - `Overview` -> requires `project.projects.view`
       - `Tasks` (Kanban / Table / Timeline) -> requires `project.tasks.view`; creating/editing/dragging/subtasks/column settings requires `project.tasks.create` / `edit` / `delete` / `manage`
       - `Discussions` -> requires `project.discussions.view`; posting/replying/reacting requires `project.discussions.create` / `edit` / `delete` / `manage`
       - `Team Members` -> requires `project.members.view`; `Invite Your Members` / changing access / removing requires `project.members.manage` / `create` / `edit` / `delete`
       - `Notifications` & `Notification Settings` -> requires `project.notifications.view` / `edit` / `delete` / `manage`
       - `Files` -> requires `project.files.view`; Upload (`create`), Rename (`edit`), Duplicate (`create`), Delete (`delete`)
       - `Integrations` -> requires `project.integrations.view`; Connect/Toggle requires `project.integrations.manage`
     - Notice: For Employees, `All Projects` lists only **assigned / workspace-visible projects** where their `ProjectMember.accessLevel` is NOT `"no_access"` (whereas Tenant/Workspace Admin sees all tenant projects).

---

## 5. Patterns to Follow & Anti-Patterns to Avoid
- **Follow**:
  - `AGENTS.md`: `@/components/ui/*` primitives, Lucide/Phosphor vector icons (zero raw emojis in UI chrome — emoji reactions inside user-generated Discussion pills use structured reaction buttons), `res?.data || res || {}` safe API unwraps.
  - Existing Add-on registry chain: `canonical-133-addons.seed.ts` -> `unified-catalog.service.ts` -> `addon-navigation.ts` -> `navigation-resolver.ts` -> `tenant-addons.ts`.
  - Fail-closed `hasPermission()` + `requirePermission()` enforcement on every CRUD mutation.
- **Avoid**:
  - Deleting existing `projects.routes.ts` endpoints (`/milestones`, `/generate-invoice`, `/notes`) or breaking existing DB columns — use additive Prisma columns & tables.
  - Putting unguarded `/projects` UI actions that fail with 403 silently instead of hiding/disabling unpermitted controls cleanly.
