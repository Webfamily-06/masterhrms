# Project Template — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/project-template-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Project Template – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, manage, and reuse project templates in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/project-template-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ProjectTemplate |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 926 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Project, Projects, Workflow |
| **Detected UI Actions** | Search, Grid View, View, Convert, Delete, Edit, Create, Assign |

---

## 2. End-to-End Functional Flow Explanation

Prerequisites require purchasing and activating the core Project Add-On. Delivery leads begin by converting an existing project into a Project Template (selecting structural components to retain) or managing listed templates on the Project Template directory page via search, status, and date filters. Clicking View opens the Template Details dashboard where managers inspect overview cards, edit core metadata (status, dates, budget, description), invite or remove Team Members and Clients with confirmation dialogs, and refine nested blueprints: Milestones (title, cost, dates, progress slider), Tasks (priority, duration, milestone link, multi-user assignees, workflow stage), and Bug Reports (priority, assignees, bug stages). When a new client engagement starts, the manager clicks 'Convert to project' from the template list, instantiating a fresh live project in the Project Add-On with all preserved milestones, tasks, bug structures, and relational links intact.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Ensure Core Project Add-On Active"] --> B["Convert Completed Project into Reusable Template"]
  B --> C["Browse & Filter Templates by Status & Date Range"]
  C --> D["Open Template Details Overview & Manage Team/Clients"]
  D --> E["Configure Milestones with Cost, Dates & Progress Bars"]
  E --> F["Define Template Tasks & Bug Reports with Stages & Priorities"]
  F --> G["Trigger Convert to Project Action"]
  G --> H["Instantiate Live Project Preserving Relationships & Budgets"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Template Listing & Filtering | PMO user searches by keyword or filters templates by Status (Ongoing, Onhold, Finished) and Date Range | Executes paginated filtered query across template records joining assigned user avatars and budget fields | Renders updated Table View rows displaying Name, Users avatars, Budget, Start/End Dates, Status badge, and Convert/View/Edit/Delete actions |
| Team & Client Roster Mutation | Manager adds members via multi-select dropdown, invites a client, or removes an existing participant on Template Details | Checks role-based permission visibility, prompts confirmation dialog for removals, and updates template-user/client pivot tables | Refreshes Team Members and Clients sections with updated avatar badges and enforces scoped access permissions |
| Milestone Creation & Progress Editing | Manager submits a Milestone with Title, Cost, Start/End Dates, and adjusts the 0–100% progress slider during editing | Validates required title, currency cost, and date bounds, computes overdue flags against current date, and stores progress percentage | Displays milestone row with inline visual progress bar, cost readout, and overdue date highlighting when past end date |
| Task & Bug Stage Workflow Configuration | Manager creates a template Task or Bug Report with Priority (High/Medium/Low), multi-user assignment, duration, milestone link, and Stage | Validates required title and relational foreign keys (milestone_id, stage_id, assignee IDs) and persists entity | Appends record to the Task or Bug Report table with color-coded Priority and Stage badges and assigned user avatars |
| Template-to-Project Conversion | Project Manager clicks 'Convert to project' on a template row | Clones template header, team/client rosters, milestones, tasks, and bug items inside a transactional write preserving milestone-to-task linkages | Creates a new active project inside the core Project Add-On and confirms successful instantiation without altering the source template |


### Documented Data Table Schemas
- **Columns:** Title, Priority, Stage, Assigned Users, and Duration
- **Columns:** Title, Priority, Assigned Users, and Stage with priority and stage color coding, user avatar display, and Actions (Edit, Delete) for each bug report entry


### Documented Lifecycle & Status Transitions
- stage from the Bug Stages dropdown

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Project Template Add-On is an Add-On for the Project system that allows you to convert completed projects into reusable templates for future use. This Add-On helps organizations standardize their project workflows by creating templates that include all project components such as tasks, milestones, files, documents, and various project management tools. The templates can be easily converted back into active projects, saving time and ensuring consistency across similar projects. This Add-On requires the Project Add-On to be activated before use.

### How to Install the Add-On?

To Set Up the Project Template Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Project Add-On, so you need to purchase it first.

### How to Use The Project Template Add-On?


#### Creating and Managing Project Templates

- Projects that have been converted to project templates will be displayed on the main Project Template page. The list page shows all available templates with comprehensive information and management options.
- You can use the Search button to find specific templates, use filters to narrow results by status (Ongoing, Onhold, Finished) and date range, select items per page for pagination, and choose between Grid View and Table View to see templates in your preferred format.
- The Table View displays templates with columns showing Name, Users (Team Members with avatars), Budget, Start Date, End Date, and Status.
- When you want to convert a project template back into an active project, click the “Convert to project” action button next to the desired template. You can also use the View action to examine template details or the Delete action to remove templates that are no longer needed.
- You can create project templates in two ways. You can create from an existing project by selecting specific components to copy such as Team Members, Clients, Milestones, Tasks, and Bugs, ensuring all relationships and data are preserved. Alternatively, you can create a new template from scratch by entering the Name, Description, Budget, Start Date, End Date, assigning Team Members, and selecting a Status.

- **UI Screenshot:** `project-template-dash1.webp` — Project Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash1.webp))

#### Template Details and Overview

- When you open a project template by clicking the View action, you will see the project template name displayed at the top of the page along with Edit and Delete options for template management.
- The template overview section displays four important cards that provide quick information about the template content. The Total Tasks card shows the total number of tasks included in the template, the Bug Reports card displays the number of bugs, the Days Left card shows the remaining time calculated from the end date, and the Budget card displays the project budget in currency format.
- You will also see the Project Details Section which includes the Status indicator with color coding, Start and End dates, Description, and Edit functionality for modifying all project details.

- **UI Screenshot:** `project-template-dash2.webp` — Project Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash2.webp))

#### Team Management

- The Team Members Section displays a list of assigned team members. You can add new members via a multi-select dropdown and remove members with a confirmation dialog. Permission-based access control ensures proper authorization.
- The Clients Section displays a list of assigned clients, allows you to invite new clients to the template, and enables you to remove clients with confirmation. Permission-based visibility controls who can see client information.

- **UI Screenshot:** `project-template-dash3.webp` — Project Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash3.webp))

#### Milestone Management

- In the template details page, you will find a Milestone section with a “Create” button that allows you to add new milestones to your template. You can create milestones to organize project phases and track important deadlines within the template structure.
- When creating a milestone, you can enter the Title (required), Cost (currency input), Start Date and End Date, and Summary (description). When editing a milestone, you have access to all creation fields plus Status selection (Incomplete/Complete) and a Progress slider (0-100%).
- Each milestone is displayed in a table view with columns showing Title, Cost, Start Date, End Date, Status, and Progress. The table includes a Progress bar visualization for quick tracking and Edit and Delete actions for each milestone. Overdue dates are highlighted for easy identification.

- **UI Screenshot:** `project-template-dash4.webp` — Project Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash4.webp))

#### Tasks Management

- The Task section provides access to a comprehensive task management system within the template. To create a new task, click the “Create” button on the task section.
- Fill out the task form by entering the Task Title (required), Description, selecting Priority level (High, Medium, Low), choosing Assigned To users (multi-select), setting the Duration with a date range picker, selecting the Stage (from task stages), and assigning a Milestone.
- The task list displays a table with columns for Title, Priority, Stage, Assigned Users, and Duration. The table includes Priority badges with color coding, Stage indicators with custom colors, User avatars for assignments, and Actions (View, Edit, Delete) for each task entry.
- When you click the View action on a task, you will see comprehensive task details including description, assigned users with avatars, stage and priority information, and creation and duration dates.

- **UI Screenshot:** `project-template-dash5.webp` — Project Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash5.webp))

#### Bug Reports Management

- The Bug Report section provides a comprehensive bug tracking system within the template. To create a new bug report, click the “Create” button on the bug report section.
- Fill out the form by entering the bug title (required), adding a Description, selecting priority level from the dropdown options (High, Medium, Low), choosing assigned users from the Assign To dropdown (multi-select), and selecting the bug stage from the Bug Stages dropdown.
- The bug report list displays columns for Title, Priority, Assigned Users, and Stage with priority and stage color coding, user avatar display, and Actions (Edit, Delete) for each bug report entry.
- The system provides stage-based workflow management with assignment to multiple users and priority-based organization for effective bug tracking.

- **UI Screenshot:** `project-template-dash6.webp` — Project Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 7 product images and 6 doc images, the UI follows a structured master-detail hierarchy. The landing view offers a filterable table with avatar clusters and prominent 'Convert to project' triggers, while the Template Details view uses four top summary KPI cards above modular stacked panels for Project Details, Team Members, Clients, Milestones (with inline progress bars and overdue alerts), Tasks, and Bug Reports—all utilizing consistent color-coded priority and stage pills.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Creating and Managing Project Templates | `project-template-dash1.webp` | Project Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash1.webp) |
| 2 | Template Details and Overview | `project-template-dash2.webp` | Project Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash2.webp) |
| 3 | Team Management | `project-template-dash3.webp` | Project Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash3.webp) |
| 4 | Milestone Management | `project-template-dash4.webp` | Project Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash4.webp) |
| 5 | Tasks Management | `project-template-dash5.webp` | Project Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash5.webp) |
| 6 | Bug Reports Management | `project-template-dash6.webp` | Project Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/project-template-dash/project-template-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Project Template Add-on : Project Template Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Project Template Add-on : Project Template Updated
- **v5.6** (December 23rd 2024) [Updated]: Add-on : Project Template Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Project Template Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Use Relative Date Offsets (Day 0 + N Days) Instead of Static Calendar Dates

Template milestones and tasks currently store fixed Start/End calendar dates from the original completed project, causing immediate 'overdue date highlighting' on templates and requiring manual date edits after conversion. Replace absolute dates in templates with relative offsets (e.g., Kickoff + 5 business days) and prompt for a single Target Kickoff Date during 'Convert to project' to auto-recalculate every milestone and task schedule.

### 6.2 [Architecture & API] Support Template Versioning, Placeholder Roles, and Selective Cloning Checkboxes

Storing named individuals and clients directly inside a template creates stale assignments and accidental client exposure if cloned carelessly. Allow role-based placeholder slots (e.g., 'Lead Developer', 'QA Engineer') mapped to real users at conversion time, and maintain immutable template versions (v1.0, v1.1) with audit history.

### 6.3 [UX & UI] Add Dependency Gantt Preview and Conversion Wizard

Converting a template currently happens via a single row button without previewing cost rollups or stripping sample bugs/progress percentages. Provide a guided conversion modal showing total milestone budget, task count, option to reset milestone progress to 0%, and option to exclude sample bug reports.

### 6.4 [Master HRMS Integration] Reuse Project Template Engine for Structured HR Onboarding & Offboarding Playbooks

The milestone + multi-assignee task + stage blueprint pattern maps directly to Master HRMS employee lifecycle checklists (Pre-boarding, Day 1 IT Setup, 30-60-90 Day Goals, Offboarding Asset Clearance). Extending templates with HRM role placeholders (Reporting Manager, IT Admin, Payroll Specialist) unifies project delivery and HR workflow templates.
