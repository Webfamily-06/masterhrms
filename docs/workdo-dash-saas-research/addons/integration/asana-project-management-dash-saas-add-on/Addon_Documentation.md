# Asana Project Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/asana-project-management-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Asana Project Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to connect Asana projects, tasks, and workflows with WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/asana-project-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AsanaProjectManagement |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 983 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Account, Project, Projects, Workspace |
| **Detected UI Actions** | Create, Search, Delete, View, Assign, Edit, Kanban |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by generating a Personal Access Token in Asana (`https://app.asana.com/0/my-apps`) and saving it under Settings > Asana Project. Opening Asana in the sidebar lands on Manage Workspaces, listing all accessible Asana workspaces by ID and name. From a workspace row, admins drill into Manage Users to search or add workspace members, or open Manage Projects to create projects with Start/Due Dates, Project Color, and a Workspace User as Project Owner. Clicking View on any project opens the Project Details hub displaying live health KPI cards (total, completed, pending, overdue tasks, days left), project Sections management (Add/Edit/Delete sections), and Team Members assignment. Clicking Tasks on a project opens Manage Tasks, where managers create tasks assigned to project members inside chosen sections, filter/search the backlog, and toggle tasks between Completed and Pending via Mark Completed / Mark Uncompleted actions—pushing all mutations live to Asana.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enter Asana Access Token in Settings"] --> B["Open Sidebar Asana / Manage Workspaces"]
  B --> C["Manage Workspace Users Directory"]
  B --> D["Manage Workspace Projects with Owner Dates and Color"]
  D --> E["View Project Details KPI Cards Sections and Team Members"]
  E --> F["Manage Project Tasks Assign Member Due Date and Section"]
  F --> G["Toggle Mark Completed or Uncompleted Synced to Asana"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Asana Token Authentication | Admin saves the Asana Personal Access Token in Settings > Asana Project | Authenticates with Asana REST API using Bearer token and retrieves the user's accessible Workspaces list | Populates Manage Workspaces table with Workspace ID, Workspace Name, and drill-down action buttons for Users and Projects |
| Project Creation with Workspace Owner | PM clicks Create on Manage Projects, fills Name, Description, Start/Due Dates, picks Project Owner (from workspace users) and Project Color, and submits | Dispatches Asana Create Project API call scoped to the selected Workspace GID | Appends the project to Manage Projects (Name, Start Date, Due Date, Status, Assign User) and initializes its Project Details workspace |
| Project Details Health & Section Configuration | PM clicks View on a project, adds a new Section, or adds a Team Member from workspace users | Aggregates project task metrics (total, completed, pending, overdue, days left) and calls Asana Sections/Memberships endpoints | Updates the Overview KPI cards, inserts the new Section card, and adds the member to the project assignee pool |
| Task Creation & Section Assignment | User clicks Create on Manage Tasks, selects an Assignee from project members, picks a Section and Due Date, and submits | Creates the task via Asana Tasks API and attaches it to the specified project section | Displays the task in the Manage Tasks table (Task Name, Assign Users, Due Date, Status, Section) and syncs it to Asana immediately |
| One-Click Task Completion Toggle | Team member clicks Mark Completed or Mark Uncompleted in the Tasks Actions column | Sends `PUT /tasks/{task_gid}` toggling `completed: true/false` on Asana | Transitions the task status badge between Completed and Pending and recalculates the parent project's Completed/Pending/Overdue KPI counters |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Asana Project Management Add-On helps you connect your Asana account to manage projects and tasks from within the platform. By adding your Asana API key in the system settings, you can link your workspace and access your projects without switching between different apps. This makes project tracking easier and keeps everything in one place.

With this Add-On, you can create, assign, and follow tasks directly in Dash SaaS, and all changes will be updated in Asana. It helps teams stay organized by giving a clear view of project progress, deadlines, and responsibilities. Whether working on small tasks or big projects, this integration makes teamwork smoother and improves productivity.

### How to Install the Add-On?

To Set Up the Asana Project Management Add-On you can follow this link: Setup Add-On.

### How to use the Asana Project Management Add-On?

- Once you install the Add-On, go to the sidebar and go to the Settings.
- Find the Asana Project in it, and enter the Purchase Access Token.
- To generate the Access Token, follow this link: https://app.asana.com/0/my-apps
- After that, go to the Sidebar and find the Asana click on that you navigate on Manage Workspaces.

- **UI Screenshot:** `asana-project-management-dash1.webp` — asana project management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash1.webp))

#### Manage Workspaces

- On this page, you will get to see the list of WorkSpaces, including all the details like number, workspace ID, workspace name, and an action column from which you can easily view Projects, Users, and buttons for edit through which you can edit the workspace whenever you want.

- **UI Screenshot:** `asana-project-management-dash2.webp` — asana project management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash2.webp))

#### Manage Users

- If you click on workspaces action “Users” button you can see the list of users added in that particular workspace. To add a new user in this workspace, click on the “Create” button at the top of the Manage users page. Just enter the email ID and “add user” button click that user add in Users list.
- The list page shows all Users with columns displaying Avatar, Name, Email, User ID and Type. You can use the Search buttons to find user information. In the Actions column, click on the “Delete” button and you can remove the user record.

- **UI Screenshot:** `asana-project-management-dash3.webp` — asana project management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash3.webp))

#### Manage Projects

- If you click on workspaces action “Projects” button you can see the number of Projects created in that particular workspace. To create a new project in this workspace, click on the “Create” button at the top of the Manage Projects page.
- Enter the Project Name, Description, select Start Date and Due Date, Select the Project Owner from the dropdown is fetched from the workspace users module, select the Project Color from the dropdown, select the Default View from the dropdown, select the Privacy Setting and Public Project toggle button on/off and Archived toggle button manage on/off.
- After reviewing the details, click the Create button to create the Project.
- The list page shows all Projects with columns displaying Name, Start Date, Due Date, Status and Assign User. You can use the Search and Filters buttons to find Project information.

- **UI Screenshot:** `asana-project-management-dash4.webp` — asana project management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash4.webp))

#### Project Details

- Actions column, click on the “View” button and you can see the Project Details page in this page. In this you can see the Project Details Section in like Status, Start Date, Due Date, Description.
- Project Overview section in which you can see the cards like numbers of Tasks, number of Completed tasks, number of Pending tasks, number of Overdue tasks, number of Days Left, number of Team Members assigned in project. And Overall Progress.
- Below you can add the section click on this “Add Section” button. Just enter the Section Name and “Create” button click that Section add in the section card. You can edit and delete this section.
- You can add Team Members in this project click on Add Member button on the Team members Card in you can see. Select the User from the dropdown is fetched from the workspace Users module. And click the add member button then a member is added in the project.
- Also you can see the Tasks by Assignee card if the user was assigned tasks you can see.
- And click on the top “View Tasks” button to see the number of tasks in this particular project.

- **UI Screenshot:** `asana-project-management-dash5.webp` — asana project management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash5.webp))

#### Manage Tasks

- Projects Actions column, click on the “Tasks” button and you can see the number of tasks in this particular project. To create a new task in this project, click on the “Create” button at the top of the tasks page.
- Enter the Task Name, Description, Select the Assignee from the dropdown is fetched from the project in assign members. Select the Due Date, and select the Section from the dropdown that is fetched from the project sections. Click on the create button and add this task to your list.
- The list page shows all Tasks with columns displaying Task Name, Assign Users, Due Date, Status and Section. You can use the Search and Filters buttons to find task information.
- Actions column, click on this “Mark Completed” button task is completed. And clicking on the “Mark Uncompleted” button task is converted into the Pending And click on “Edit” button you can modify the task details, and click on the “Delete” button to remove the task record.
- When you click on the “View” button, you can see the Task Details. Like Task name, Assignee user, Due Date, Status, Description.
- Comments
- Files
- Subtasks
- At the top of the Tasks page, there are several buttons available. The first button is for the Task Board, here you can have a Kanban view of the tasks, listed according to their Sections. You can also drag & drop the tasks within different Sections easily. You can view the task details, add comments, files, and sub tasks easily. You can also edit or delete the task whenever you want.
- After that, there is a button for Timeline through which you can see the timeline of the tasks.
- At last, you can have a calendar view of the tasks so that you can track the start date and due date easily.

- **UI Screenshot:** `asana-project-management-dash6.webp` — asana project management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product images and 6 documentation screenshots, Asana displays a well-structured 4-tier drill-down interface: Workspaces list -> Users/Projects lists -> Project Details executive dashboard (header metadata + 5-metric KPI card bar + Sections panel + Team Members card) -> Tasks table with Search, Filters, and inline completion buttons. Note a minor copy bug in setup instructions referring to 'Purchase Access Token' instead of 'Personal Access Token', and signals mention Kanban though the documented task screen primarily outlines a structured table view.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Asana Project Management Add-On? | `asana-project-management-dash1.webp` | asana project management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash1.webp) |
| 2 | Manage Workspaces | `asana-project-management-dash2.webp` | asana project management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash2.webp) |
| 3 | Manage Users | `asana-project-management-dash3.webp` | asana project management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash3.webp) |
| 4 | Manage Projects | `asana-project-management-dash4.webp` | asana project management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash4.webp) |
| 5 | Project Details | `asana-project-management-dash5.webp` | asana project management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash5.webp) |
| 6 | Manage Tasks | `asana-project-management-dash6.webp` | asana project management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asana-project-management-dash/asana-project-management-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.2** (April 16th 2025) [Added]: Add-on : Asana Project Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Replace Single Personal Access Token (PAT) with Asana OAuth 2.0 App Flow

A single admin PAT attributes every Dash SaaS task creation and completion inside Asana to that one admin account, breaking audit accountability and risking full exposure if the admin leaves. Adopt Asana OAuth 2.0 with per-user token storage and automatic refresh, and fix the 'Purchase Access Token' UI/doc mislabeling.

### 6.2 [UX & UI] Add Section-Grouped Kanban Board, Subtasks, and Task Dependencies

Project Details already manages Asana Sections cleanly, making a drag-and-drop Section Kanban board view a natural upgrade over the flat Tasks table—alongside subtask hierarchies and task comments.

### 6.3 [Architecture & API] Handle Asana Cursor Pagination and Webhook Event Sync for Large Workspaces

Enterprise Asana workspaces contain thousands of tasks and hundreds of users; unpaginated API calls can trigger Asana 429 rate limits or timeouts. Implement cursor-based pagination, `opt_fields` payload trimming, and Asana Webhooks for incremental updates.

### 6.4 [Master HRMS Integration] Map Asana Users to Master HRMS Employees for Capacity Utilization & Timesheet Auto-Fill

Link Asana workspace User IDs to Master HRMS Employee profiles so project managers see active leave/PTO badges right next to Asana assignees (preventing task assignment to employees on leave) and let employees import completed Asana tasks into weekly HRMS timesheets.
