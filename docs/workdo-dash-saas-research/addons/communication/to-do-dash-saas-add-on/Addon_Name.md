# To Do — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | To Do |
| **Full Marketplace Title** | To Do – Dash SaaS Add-On |
| **SEO Positioning Headline** | To-Do List Software for Daily Personal Task Management |
| **Slug / Product ID** | `to-do-dash-saas-add-on` (WP ID: `10234`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #54 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 102 sales · 4.9/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 February 2024 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/to-do-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/to-do-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ToDo |
| **Captured Media Assets** | 6 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 991 Words |

---

## 2. Core Add-On Function

To Do is a cross-module personal and team task tracker in WorkDo Dash SaaS that bridges ad-hoc daily work with structured ERP modules such as HRM, Accounting, CRM, Assets, Contract, Retainer, CMMS, and Fleet. Users organize tasks across customizable color-coded workflow stages and switch fluidly between List, Kanban Board, and Calendar views. By linking every to-do item to a specific enabled ERP module and priority level, it prevents operational follow-ups from getting lost in external sticky notes or spreadsheets.

### Primary Roles & Actors
- **Individual Employee / Contributor**
- **Department Manager / Team Lead**
- **HR Operations Specialist**
- **Operations / Project Coordinator**

### Key Functional Capabilities
- Cross-module task creation linking items to any enabled Dash SaaS module (HRM, Accounting, CRM, Assets, Contract, Retainer, CMMS, Fleet) with assigned users, start/end duration, priority radio levels, and AI-assisted descriptions
- Customizable Task Stage workflow setup with custom stage names, swatch/hex color assignment, drag-and-drop stage ordering, and designated completion stage
- Interactive Kanban Board View grouping color-coded task cards by stage with per-stage workload counts and drag-and-drop status transitions
- Interactive Calendar View plotting tasks as multi-day duration bars with '+N more' overflow counters and a synchronized 'All To Dos' date-ordered list below
- Consistent quick-action toolbar across List, Board, and Calendar views including one-click Mark as Completed, View details, Edit, and Delete

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `CRM` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Configuration begins in System Setup > Task Stage, where administrators create custom workflow stages with names and hex/swatch colors and drag handles to define stage sequence and mark the completion stage. During core operations, users click Create on the To Do page, enter Title, Duration (start/end dates), Assigned To user (pulled from User Management), linked ERP Module (e.g., HRM, CRM, Accounting), Priority radio button (Low/Medium/High), starting Stage, and optional AI-assisted Description. Teams then manage execution across three synchronized lenses—List View with module column and filters, Kanban Board View with drag-and-drop stage transitions and workload counters, and Calendar View showing scheduled date bars plus the companion 'All To Dos' list—marking items complete with one click to update status across all views.

```mermaid
flowchart TD
  A["Configure Custom Task Stages, Hex Colors & Order in Setup"] --> B["Create To-Do: Title, Duration, Assignee, Module & Priority"]
  B --> C["Attach Task to Enabled ERP Module Context"]
  C --> D["View Tasks in List View with Module & Filter Controls"]
  C --> E["Drag Cards Across Stages in Kanban Board View"]
  C --> F["Inspect Schedule Bars & Daily Workload in Calendar View"]
  E --> G["Click Mark as Completed or Move to Final Stage"]
  G --> H["Update Stage Counters & Completed Status Across Views"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Task Stage Workflow Configuration | Admin creates a new Task Stage with Name and Hex Color or drags a stage handle to reorder | Persists stage metadata and recalculates sequential position indices in the stage configuration table | Immediately reorders columns and updates header colors on the Kanban Board View and Status dropdowns |
| Task Creation & Module Linking | User submits the Create To Do modal with Title, Duration, Assignee, enabled Module, Priority, Status, and optional AI description | Validates required fields, binds the task to the selected user and module identifier, and sets initial stage placement | Appends the task to the List table with its Module badge, places a card in the matching Kanban column, and plots its duration bar on the Calendar |
| Kanban Drag-and-Drop Transition | User drags a task card from one stage column to another on the Board View | Sends an asynchronous stage-update mutation updating the task's stage_id and recomputing stage card totals | Snaps card into the target stage column and updates card count badges on both source and destination stages in real time |
| One-Click Completion Action | User clicks Mark as Completed on a task card or table row | Transitions task state to the configured Completed stage and locks/toggles the completion control | Changes the action button label/state from Mark as Completed to Completed and moves the card into the completed stage |
| Calendar Overflow & Date Inspection | User switches to Calendar View when multiple tasks span the same scheduled date | Aggregates task start/end date ranges per calendar cell and prepares the chronological All To Dos side/bottom listing | Renders date bars with '+N more' busy-day indicators alongside full action buttons (View, Mark as Completed, Edit, Delete) |


### Documented State Transitions
- Status from the dropdown
- status from Mark as Completed to Completed), “View” for task details, “Edit” for modifications, and “Delete” for

---

## 5. Changelog & Version History

- **Published:** 29 February 2024 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in To Do Add-on : To Do Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in To Do Add-on : To Do Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Todo Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : To Do Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Deep Record-Level Linking & Automated HR Checklist Generation**
   Upgrade the current coarse Module dropdown (e.g., 'HRM') into a two-level Module + Specific Record picker (e.g., Employee Onboarding #EMP-204 or Offboarding Clearance) and allow HR workflows to auto-spawn assigned To-Do checklists when employees join, transfer, or exit.

2. **[Workflow & Automation] Recurring Tasks, Subtask Checklists & Overdue Escalation Alerts**
   Add recurrence rules (daily/weekly/monthly for payroll cutoffs and compliance filings), nested subtasks with progress percentage bars, and scheduled reminder notifications (email/in-app/Slack) before due timestamps expire.

3. **[UX & UI] Eliminate Duplicate Kanban/Board Navigation & Add My Tasks Filter**
   Consolidate the overlapping Kanban View / Board View entry points documented in the UI into a single unified view switcher and introduce quick saved filters ('Assigned to Me', 'Due Today', 'Overdue', 'High Priority') plus bulk stage updates.

4. **[Architecture & API] Optimistic Drag-and-Drop Concurrency & Activity Audit Trail**
   Implement optimistic UI rollbacks with version concurrency checks during Kanban drag-and-drop and record an immutable change log (who changed stage, priority, or assignee and when) for manager accountability.
