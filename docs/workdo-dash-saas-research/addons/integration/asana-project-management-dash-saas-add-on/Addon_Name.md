# Asana Project Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Asana Project Management |
| **Full Marketplace Title** | Asana Project Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Asana Integration for Cross-Functional Task Tracking |
| **Slug / Product ID** | `asana-project-management-dash-saas-add-on` (WP ID: `21329`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #261 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 7 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 March 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/asana-project-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/asana-project-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AsanaProjectManagement |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 983 Words |

---

## 2. Core Add-On Function

Bridges WorkDo Dash SaaS with Asana via an Asana Personal Access Token so agencies and cross-functional teams can oversee multiple Asana Workspaces, manage workspace Users, create and monitor Projects with live KPI overview cards and custom Sections, and execute Tasks with instant completion toggles directly inside Dash SaaS. Priced at $39 (7 sales), it delivers hierarchical multi-workspace project tracking synchronized back to Asana.

### Primary Roles & Actors
- **Workspace / PMO Administrator**
- **Project Owner / Manager**
- **Cross-Functional Team Member**
- **Resource Coordinator**

### Key Functional Capabilities
- Settings > Asana Project setup accepting an Asana Personal Access Token (labelled 'Purchase Access Token' in docs, generated via `app.asana.com/0/my-apps`)
- Multi-workspace navigation via Manage Workspaces table (number, workspace ID, workspace name) with drill-down Actions to Workspace Users and Workspace Projects
- Manage Users directory per workspace showing Avatar, Name, Email, User ID, and Type with user creation and search
- Manage Projects CRUD (Project Name, Description, Start/Due Date, Project Owner pulled from workspace users, Project Color, Status, Search & Filters) plus rich Project Details screen featuring Overview KPI cards (Total Tasks, Completed, Pending, Overdue, Days Left), custom Sections CRUD, and Team Members assignment
- Manage Tasks console scoped per project (Task Name, Description, Assignee from project members, Due Date, Section dropdown, Search & Filters) with one-click Mark Completed / Mark Uncompleted status transitions

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Projects` · `Workspace`

---

## 3. High-Level Add-On Flow

Setup begins by generating a Personal Access Token in Asana (`https://app.asana.com/0/my-apps`) and saving it under Settings > Asana Project. Opening Asana in the sidebar lands on Manage Workspaces, listing all accessible Asana workspaces by ID and name. From a workspace row, admins drill into Manage Users to search or add workspace members, or open Manage Projects to create projects with Start/Due Dates, Project Color, and a Workspace User as Project Owner. Clicking View on any project opens the Project Details hub displaying live health KPI cards (total, completed, pending, overdue tasks, days left), project Sections management (Add/Edit/Delete sections), and Team Members assignment. Clicking Tasks on a project opens Manage Tasks, where managers create tasks assigned to project members inside chosen sections, filter/search the backlog, and toggle tasks between Completed and Pending via Mark Completed / Mark Uncompleted actions—pushing all mutations live to Asana.

```mermaid
flowchart TD
  A["Enter Asana Access Token in Settings"] --> B["Open Sidebar Asana / Manage Workspaces"]
  B --> C["Manage Workspace Users Directory"]
  B --> D["Manage Workspace Projects with Owner Dates and Color"]
  D --> E["View Project Details KPI Cards Sections and Team Members"]
  E --> F["Manage Project Tasks Assign Member Due Date and Section"]
  F --> G["Toggle Mark Completed or Uncompleted Synced to Asana"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Asana Token Authentication | Admin saves the Asana Personal Access Token in Settings > Asana Project | Authenticates with Asana REST API using Bearer token and retrieves the user's accessible Workspaces list | Populates Manage Workspaces table with Workspace ID, Workspace Name, and drill-down action buttons for Users and Projects |
| Project Creation with Workspace Owner | PM clicks Create on Manage Projects, fills Name, Description, Start/Due Dates, picks Project Owner (from workspace users) and Project Color, and submits | Dispatches Asana Create Project API call scoped to the selected Workspace GID | Appends the project to Manage Projects (Name, Start Date, Due Date, Status, Assign User) and initializes its Project Details workspace |
| Project Details Health & Section Configuration | PM clicks View on a project, adds a new Section, or adds a Team Member from workspace users | Aggregates project task metrics (total, completed, pending, overdue, days left) and calls Asana Sections/Memberships endpoints | Updates the Overview KPI cards, inserts the new Section card, and adds the member to the project assignee pool |
| Task Creation & Section Assignment | User clicks Create on Manage Tasks, selects an Assignee from project members, picks a Section and Due Date, and submits | Creates the task via Asana Tasks API and attaches it to the specified project section | Displays the task in the Manage Tasks table (Task Name, Assign Users, Due Date, Status, Section) and syncs it to Asana immediately |
| One-Click Task Completion Toggle | Team member clicks Mark Completed or Mark Uncompleted in the Tasks Actions column | Sends `PUT /tasks/{task_gid}` toggling `completed: true/false` on Asana | Transitions the task status badge between Completed and Pending and recalculates the parent project's Completed/Pending/Overdue KPI counters |


---

## 5. Changelog & Version History

- **Published:** 25 March 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.2` | April 16th 2025 | Added | Add-on : Asana Project Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Replace Single Personal Access Token (PAT) with Asana OAuth 2.0 App Flow**
   A single admin PAT attributes every Dash SaaS task creation and completion inside Asana to that one admin account, breaking audit accountability and risking full exposure if the admin leaves. Adopt Asana OAuth 2.0 with per-user token storage and automatic refresh, and fix the 'Purchase Access Token' UI/doc mislabeling.

2. **[UX & UI] Add Section-Grouped Kanban Board, Subtasks, and Task Dependencies**
   Project Details already manages Asana Sections cleanly, making a drag-and-drop Section Kanban board view a natural upgrade over the flat Tasks table—alongside subtask hierarchies and task comments.

3. **[Architecture & API] Handle Asana Cursor Pagination and Webhook Event Sync for Large Workspaces**
   Enterprise Asana workspaces contain thousands of tasks and hundreds of users; unpaginated API calls can trigger Asana 429 rate limits or timeouts. Implement cursor-based pagination, `opt_fields` payload trimming, and Asana Webhooks for incremental updates.

4. **[Master HRMS Integration] Map Asana Users to Master HRMS Employees for Capacity Utilization & Timesheet Auto-Fill**
   Link Asana workspace User IDs to Master HRMS Employee profiles so project managers see active leave/PTO badges right next to Asana assignees (preventing task assignment to employees on leave) and let employees import completed Asana tasks into weekly HRMS timesheets.
