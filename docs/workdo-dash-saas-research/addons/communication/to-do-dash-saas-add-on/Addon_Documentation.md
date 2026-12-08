# To Do — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/to-do-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | To Do – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, organize, and manage tasks in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/to-do-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ToDo |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 991 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | HRM, Accounting, CRM, System Setup, Workflow |
| **Detected UI Actions** | Create, Kanban, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Configuration begins in System Setup > Task Stage, where administrators create custom workflow stages with names and hex/swatch colors and drag handles to define stage sequence and mark the completion stage. During core operations, users click Create on the To Do page, enter Title, Duration (start/end dates), Assigned To user (pulled from User Management), linked ERP Module (e.g., HRM, CRM, Accounting), Priority radio button (Low/Medium/High), starting Stage, and optional AI-assisted Description. Teams then manage execution across three synchronized lenses—List View with module column and filters, Kanban Board View with drag-and-drop stage transitions and workload counters, and Calendar View showing scheduled date bars plus the companion 'All To Dos' list—marking items complete with one click to update status across all views.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Task Stage Workflow Configuration | Admin creates a new Task Stage with Name and Hex Color or drags a stage handle to reorder | Persists stage metadata and recalculates sequential position indices in the stage configuration table | Immediately reorders columns and updates header colors on the Kanban Board View and Status dropdowns |
| Task Creation & Module Linking | User submits the Create To Do modal with Title, Duration, Assignee, enabled Module, Priority, Status, and optional AI description | Validates required fields, binds the task to the selected user and module identifier, and sets initial stage placement | Appends the task to the List table with its Module badge, places a card in the matching Kanban column, and plots its duration bar on the Calendar |
| Kanban Drag-and-Drop Transition | User drags a task card from one stage column to another on the Board View | Sends an asynchronous stage-update mutation updating the task's stage_id and recomputing stage card totals | Snaps card into the target stage column and updates card count badges on both source and destination stages in real time |
| One-Click Completion Action | User clicks Mark as Completed on a task card or table row | Transitions task state to the configured Completed stage and locks/toggles the completion control | Changes the action button label/state from Mark as Completed to Completed and moves the card into the completed stage |
| Calendar Overflow & Date Inspection | User switches to Calendar View when multiple tasks span the same scheduled date | Aggregates task start/end date ranges per calendar cell and prepares the chronological All To Dos side/bottom listing | Renders date bars with '+N more' busy-day indicators alongside full action buttons (View, Mark as Completed, Edit, Delete) |



### Documented Lifecycle & Status Transitions
- Status from the dropdown
- status from Mark as Completed to Completed), “View” for task details, “Edit” for modifications, and “Delete” for

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The To Do System is a comprehensive task management software designed to help teams organize, track, and manage their tasks efficiently. This system provides multiple viewing options, including list view, board view, and calendar view, to accommodate different work styles and preferences. Users can create tasks with detailed information, assign them to team members, set priorities, and track progress through customizable stages. The system includes task stage management for workflow customization, filtering options by priority and stages, and visual task management through drag-and-drop functionality on boards.

### How To Install To Do Add-On?

To Set Up the To Do Add-On you can follow this link: Setup Add-On.

### How to Use the To Do Add-On?


#### To Do Management

- To create a new task, click the “Create” button on the To Do page. Enter the task title and set the duration. Select the assigned-to user from the dropdown (which comes from user management)
- Select a Module from the dropdown. Available modules include Accounting, CRM, HRM, and other enabled modules. Select the priority level by choosing one of the radio buttons: Low, Medium, or High.
- Select the task’s starting Status from the dropdown. If needed, click Manage stages here. Create stage to add a new stage. Optionally enter a Description (or use the AI assist icon), then click Create to save or Cancel to discard.
- The list page displays all tasks with various filtering and viewing options. Use the Setup button to access system settings, the Boards button to switch to the Kanban board view, the Calendar button to switch to the calendar view, and the search field to find specific tasks by title or module.
- Each row in the list displays the task title, assigned users, module, priority, status, and due date. The Status column is a color-coded dropdown badge matching the task stage colors; click it to change the task’s stage directly (New, Open, Working, Completed).
- In the Actions column, “Mark as Completed” updates the task status to Completed. “View” shows the to-do details, “Edit” allows modifications, and “Delete” removes the task. Once a task is marked Completed, the Edit option is no longer available; only View, a disabled Mark as Completed icon, and Delete remain.

- **UI Screenshot:** `to-do-dash1.webp` — to-do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash1.webp))

#### Kanban View

- The Board View provides a visual kanban-style task management interface. Access this view by clicking the Boards icon from any to-do page.
- The board displays all task stage statuses along with the count of cards under each status. You can view the name of each task stage and its assigned color as configured in the system setup.
- All cards are displayed according to their current status, with each card showing the title, priority, Module, assigned users, and due date.
- Note: The same actions (View, Mark as Completed, Edit, Delete) described under To Do Management are available here.
- The board supports drag-and-drop functionality, allowing you to easily move cards between stages. When you drag a card to a different stage, the task status is automatically updated based on its new position, providing seamless workflow management.

#### Board View

- The Board View provides a visual kanban-style task management interface. Access this view by clicking the “Kanban view” button from any to-do page.
- The board displays all task stage statuses along with the count of cards under each status. You can view the name of each task stage and its assigned color as configured in the system setup.
- All cards are displayed according to their current status, with each card showing priority, Add-On, title, description, duration, and assigned to information.
- Action buttons are available on each card including “Mark as Completed” (changes status from Mark as Completed to Completed), “View” for task details, “Edit” for modifications, and “Delete” for removal.
- The board supports drag and drop functionality, allowing you to easily move cards between stages. When you drag a card to a different stage, the task status is automatically updated based on its new position, providing seamless workflow management.

- **UI Screenshot:** `to-do-dash2.webp` — to-do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash2.webp))

#### Calendar View

- The Calendar View displays tasks based on their scheduled duration for better time management. Access this view by clicking the Calendar button from any to-do page. Tasks appear on the calendar as colored bars, using the stage’s assigned color, spanning the dates set during creation.
- In the Calendar View, task names are displayed as bars on their respective dates. When multiple tasks fall on the same day, a “+N more” indicator shows how many additional tasks are scheduled for that date, helping you understand workload distribution.
- Besides the calendar, the “All To Dos” list displays all records organized by date, showing the task name, priority level, Module name, start date, end date, assigned users, and status for each entry. This provides a comprehensive overview of your scheduled tasks in chronological order.
- Note: The same actions (View, Mark as Completed, Edit, Delete) described under To Do Management are available here.

- **UI Screenshot:** `to-do-dash3.webp` — to-do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash3.webp))

#### System Setup


##### Task Stage

- To create a new stage, click the “Create” button on the Task Stage page. Enter a Name for the stage and choose a Color, either from the color swatch or by entering a hex code directly.
- In the list page, each stage displays a drag handle to reorder it, a number showing its position in the workflow, a color swatch, the stage name, and, for the stage marked as the completion stage, a “Completed Stage” label, indicating where tasks move when marked as completed.
- In the Action column, you can use Edit to the stage to update its name or color, or Delete to remove it.

- **UI Screenshot:** `to-do-dash4.webp` — to-do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash4.webp))

#### Module Linking in To Do

- The Module field helps in connecting the task to a particular record in any enabled Add-On.
- Once linked, users can identify the module context of each task in the list view.
- The Module column in the table view shows which module the task belongs to.
- This linking allows users to view and manage tasks within the correct business process or workflow.
- It helps in breaking down larger module items into actionable To Dos.

- **UI Screenshot:** `to-do-dash5.webp` — to-do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product screenshots and 5 documentation screenshots (refined in v7.9 and v8.3 for UI polish, responsiveness, and RTL), the module offers a unified top toolbar switching seamlessly between Setup, List View, Kanban/Board View, and Calendar View. Cards display priority pills, module labels, assignee avatars, duration badges, and inline action buttons; the Task Stage setup screen presents a sortable table with drag handles, position numbers, and color swatches.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | To Do Management | `to-do-dash1.webp` | to-do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash1.webp) |
| 2 | Board View | `to-do-dash2.webp` | to-do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash2.webp) |
| 3 | Calendar View | `to-do-dash3.webp` | to-do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash3.webp) |
| 4 | Task Stage | `to-do-dash4.webp` | to-do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash4.webp) |
| 5 | Module Linking in To Do | `to-do-dash5.webp` | to-do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/to-do-dash/to-do-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 29 February 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in To Do Add-on : To Do Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in To Do Add-on : To Do Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Todo Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : To Do Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Deep Record-Level Linking & Automated HR Checklist Generation

Upgrade the current coarse Module dropdown (e.g., 'HRM') into a two-level Module + Specific Record picker (e.g., Employee Onboarding #EMP-204 or Offboarding Clearance) and allow HR workflows to auto-spawn assigned To-Do checklists when employees join, transfer, or exit.

### 6.2 [Workflow & Automation] Recurring Tasks, Subtask Checklists & Overdue Escalation Alerts

Add recurrence rules (daily/weekly/monthly for payroll cutoffs and compliance filings), nested subtasks with progress percentage bars, and scheduled reminder notifications (email/in-app/Slack) before due timestamps expire.

### 6.3 [UX & UI] Eliminate Duplicate Kanban/Board Navigation & Add My Tasks Filter

Consolidate the overlapping Kanban View / Board View entry points documented in the UI into a single unified view switcher and introduce quick saved filters ('Assigned to Me', 'Due Today', 'Overdue', 'High Priority') plus bulk stage updates.

### 6.4 [Architecture & API] Optimistic Drag-and-Drop Concurrency & Activity Audit Trail

Implement optimistic UI rollbacks with version concurrency checks during Kanban drag-and-drop and record an immutable change log (who changed stage, priority, or assignee and when) for manager accountability.
