# Jira — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/jira-add-on-workdo-dash-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Jira – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Jira integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/jira-add-on-workdo-dash-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Jira |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1384 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Account, Project, Projects, System Setup, Workflow, Lead |
| **Detected UI Actions** | Kanban, Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by generating an Atlassian API Token from `id.atlassian.com/manage-profile/security` and saving Email, API Token, and Jira Base URL under Settings > Jira. Admins then configure taxonomy under System Setup by creating Project Categories and reusable JQL Filters. Under Manage Projects, teams create or inspect projects (with unique Project Keys and categories), clicking Show to review lead details and Issue Type hierarchy levels (Epic, Story, Task, Subtask). Under Manage Boards, Scrum Masters create or open Kanban and Scrum boards; clicking View loads the board's Issues list (Key, Summary, Status, Priority, Assignee, Reporter, Created date) and Sprint schedule (ID, Name, State, Start/End dates). Meanwhile, the Users card directory lets leads filter teammates by Name or Email to streamline issue assignments and sprint staffing.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Jira Email API Token and Base URL in Settings"] --> B["Define Project Categories and JQL Filters in System Setup"]
  B --> C["Manage Jira Projects and Inspect Issue Type Hierarchies"]
  C --> D["Create or Open Kanban and Scrum Boards"]
  D --> E["Track Issues Key Summary Status Priority and Sprints"]
  E --> F["Search Jira Users Card Directory for Sprint Planning"]
  F --> G["Synchronize Agile Project Progress with Atlassian Jira"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Atlassian Basic Auth Configuration | Admin saves Atlassian Email, API Token, and Jira Base URL in Settings > Jira | Authenticates HTTP Basic headers (`email:api_token`) against Jira Platform REST API v3 and Agile API v1 | Connects the workspace and populates System Setup, Projects, Boards, and Users sections from the remote Jira instance |
| Project Categories & JQL Filter Creation | Admin creates a Project Category or saves a Filter containing a JQL Query string | Submits `POST /rest/api/3/projectCategory` or `/rest/api/3/filter` with JQL validation against Jira | Lists the saved category or JQL filter (Name, Description, View/Edit/Delete) for reusable project grouping and querying |
| Project Lifecycle & Hierarchy Inspection | PM creates a project (Name, unique Key, Category, Description) or clicks Show on an existing project | Invokes Jira Project APIs and fetches project metadata (Style, Simplified, Private, Lead) plus Issue Type schemas with hierarchy levels | Renders the project detail header alongside the structured Issue Types table (Icon, Name, Description, Type, Hierarchy Level) |
| Board, Issue & Sprint Telemetry Load | User creates a Kanban/Scrum board or clicks View on a board row | Queries Jira Agile API (`/rest/agile/1.0/board/{id}/issue` and `/sprint`) for issues and active/closed sprints | Displays board identity metadata alongside full Issues (Key, Summary, Status, Priority, Assignee, Reporter, Created) and Sprints (ID, Name, State, Start/End Date) tables |
| User Card Directory Filtering | Lead filters the Users screen by Name or Email | Queries/filters synchronized Jira user accounts matching the entered search criteria | Displays responsive user cards with avatar, name, and email to assist sprint staffing and assignment |


### Documented Data Table Schemas
- **Columns:** Name, Description, and Actions
- **Columns:** Name, Description, and Actions
- **Columns:** Icon, Name, Description, Type, and Hierarchy Level
- **Columns:** Icon, Name, Description, Type, and Hierarchy Level
- **Columns:** Key, Summary, Status, Priority, Assignee, Reporter, Created date, and Actions
- **Columns:** Key, Summary, Assignee, Status, and Actions
- **Columns:** ID, Name, State, Start Date, and End Date


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Jira Integration System is a comprehensive software solution designed to seamlessly connect and manage your Jira projects, boards, issues, and sprints from within your application. This system enables organizations to efficiently track project progress, manage development workflows, and coordinate team activities by integrating directly with Atlassian Jira. The system provides complete project management capabilities, including project categorization, board management, issue tracking, sprint planning, and user management. It supports both Kanban and Scrum methodologies, allowing teams to work with their preferred agile framework while maintaining centralized oversight and reporting capabilities.

### How to Install the Add-On?

To Set Up the Jira Add-On, you can follow this link: Setup Add-On.

### How to Use the Jira Add-On?


#### Settings Configuration

- The Settings Configuration section allows you to establish the connection between your application and your Jira instance by configuring the necessary authentication credentials.
- To set up the Jira integration, navigate to Settings and then select Jira. You will need to configure three essential fields: Email, API Token, and Base URL.
- For the Email field, enter the email address associated with your Jira account. This should be the same email you use to log into your Atlassian account.
- To generate an API Token, follow these steps: Log in to your Atlassian account at https://id.atlassian.com/manage-profile/security
- Under the “API token” section, click “Create and manage API tokens” or go directly to https://id.atlassian.com/manage-profile/security/api-tokens
- Click “Create API token”, give it a meaningful label for identification, and click “Create”. Copy the generated token and paste it into the API Token field in your application.
- For the Base URL, go to your Jira instance in your browser and copy the URL from the address bar, such as https://yourdomain.atlassian.net. Paste this URL into the Base URL field to complete the configuration.
- Once all fields are filled, save the configuration to establish the connection with your Jira instance.

- **UI Screenshot:** `jira-dash1.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash1.webp))

#### System Setup

The System Setup section provides essential configuration options for organizing your Jira integration, including project categories and custom filters.

##### Manage Project Categories

- To create a new project category, click the “Create” button on the Project Categories page. Fill in the category name and provide a description that explains the purpose or scope of this category.
- The list page includes Add and Search buttons for easy management. The table displays columns for Name, Description, and Actions.
- Available actions include the View button to view category details, Edit to modify the category information, and Delete to remove the category from the system.

- **UI Screenshot:** `jira-dash2.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash2.webp))

##### Manage Filters

- To create a new filter, click the “Create” button on the Filters page. Enter the filter name and description. In the JQL Query field, write your Jira Query Language statement to define what issues this filter should return. You can also check the “Add to favorites” checkbox to make this filter easily accessible.
- The list page features Add and Search buttons for filter management. The display columns for Name, Description, and Actions. You can use the View button to view filter details, Edit to modify the filter settings, or Delete to remove the filter.

- **UI Screenshot:** `jira-dash3.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash3.webp))

### Manage Projects

- To create a new project, click the “Create” button on the projects page. Enter the project name and provide a unique project key that will identify your project. Select a category from the available project categories and assign a project lead who will be responsible for managing the project.
- Add a detailed description explaining the project’s purpose and scope. The list page displays all projects with columns showing No, Avatar, Name, Key, Private, Project Type, and Actions. You can search for specific projects, export the project list, or perform various actions.
- Available actions include Show to view complete project details, Edit to modify project information, and Delete to remove the project. When you click Show, the project details page displays a comprehensive header section with the project avatar, project name, and description.
- The header also shows important project information including Key, Type, Style, Assignee Type, Private status, Simplified, and Project Lead details with avatar and name. Below the header, there is an Issue Types section that displays a detailed table with columns for Icon, Name, Description, Type, and Hierarchy Level.
- This table shows all available issue types including Task, Bug, Story (stories track functionality or features expressed as user goals), Epic (epics track collections of related bugs, stories, and tasks), and Subtask (subtasks track small pieces of work that are part of a larger task).

- **UI Screenshot:** `jira-dash4.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash4.webp))

- When you click the view button, below the header, there is an Issue Types section that displays a detailed table with columns for Icon, Name, Description, Type, and Hierarchy Level. This table shows all available issue types, including Task, Bug, Story, Epic, and Subtask. Each issue type shows its specific icon, detailed description, type classification, and hierarchy level. The page also includes a Task Types and Progress Stages section that provides expandable configurations for managing different task types and their workflow stages.

- **UI Screenshot:** `jira-dash5.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash5.webp))

### Manage Boards

- To create a new board, click the “Create” button on the boards management page. Enter the board name and select the project this board will belong to. Choose the board type from either Kanban or Scrum based on your workflow requirements. Provide a description that explains the board’s purpose and usage.
- The list page shows all boards with columns displaying No, Avatar, Name, Type, Project Name, Project Key, Project Type, Private, and Actions. You can search for specific boards, export the board list, or perform management actions. Available actions include Show to view complete board information, and Delete to remove the board.
- When you click the View button, the board details page displays comprehensive information including the board name, a unique board ID number, project key, project type key, and board type.
- The page shows a detailed Issues section with a table containing columns for Key, Summary, Status, Priority, Assignee, Reporter, Created date, and Actions. Each issue displays, issue summary or title, current status (To Do, In Progress, Done, QA test), priority level (Medium), assigned user, reporter information, creation date, and action buttons for Show and Estimation. Additionally, the page includes tabs for Sprints and Epics which display relevant information when the board type is Scrum.
- The Issues section provides tools for managing and tracking individual work items within your Jira projects.
- The main functionality in this section focuses on issue estimation. You can view the Estimation Value for issues to help with project planning and resource allocation.
- The list page includes a Search button to help you find specific issues. The table displays columns for Key, Summary, Assignee, Status, and Actions. Available actions include the View button to view detailed issue information and Estimation to view the issue’s estimation value.

- **UI Screenshot:** `jira-dash6.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash6.webp))

- When you click the View Button, you can view comprehensive issue details including all relevant information about the work item.
- When you click the Estimation action, you can access the estimation page where you can view the current estimation value. This feature is particularly useful for sprint planning and tracking project progress.
- The Sprints section enables you to manage sprint cycles for your Scrum-based projects.
- To create a new sprint, click the “Create” button on the sprints page. Enter the sprint name and define the sprint goal, which should clearly describe what the team aims to accomplish during this sprint cycle.
- The list page features Add and Search buttons for sprint management. The table displays columns for ID, Name, State, Start Date, and End Date.
- The sprint status is automatically managed by Jira and reflects the current state of the sprint cycle.

- **UI Screenshot:** `jira-dash7.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash7.webp))

### Users

- The Users section provides access to user information and filtering capabilities for team management.
- This section allows you to search and filter users based on specific criteria. You can filter users by Name and Email to quickly find team members or stakeholders.
- The list page includes a Search button to help you locate specific users. Instead of a traditional table format, users are displayed as cards showing the user’s avatar, name, and email address. This visual format makes it easy to identify and select team members for project assignments or communication purposes.
- The search functionality is particularly useful when you need to assign issues, add users to projects, or identify team members for sprint planning activities. After completing the configuration process, the users created on the Jira will be visible on our platform as well.

- **UI Screenshot:** `jira-dash8.webp` — Jira ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 12 product screenshots and 8 documentation images, Jira is the second-most comprehensive external workspace integration in Batch 6 (behind WHMCS). It presents clean enterprise information density: a System Setup sub-navigation (Categories + JQL Filters), tabular Projects and Boards directories with rich header-plus-subtable Show/View pages (Issue Types, Issues, Sprints), and an avatar-based card grid for Users. However, issue creation/transition workflows (dragging issues across Scrum columns, logging worklogs, or transitioning workflow statuses) are only lightly surfaced compared to read/view tables.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `jira-dash1.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash1.webp) |
| 2 | Manage Project Categories | `jira-dash2.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash2.webp) |
| 3 | Manage Filters | `jira-dash3.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash3.webp) |
| 4 | Manage Projects | `jira-dash4.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash4.webp) |
| 5 | Manage Projects | `jira-dash5.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash5.webp) |
| 6 | Manage Boards | `jira-dash6.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash6.webp) |
| 7 | Manage Boards | `jira-dash7.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash7.webp) |
| 8 | Users | `jira-dash8.webp` | Jira | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jira-dash/jira-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.5** (July 14th 2025) [Added]: Add-on : Jira Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Enable Interactive Issue Creation, Workflow Transitions, and Jira Worklog Sync

The current board View renders Issues in a table without documented drag-and-drop status transitions or time logging. Implement Jira `transitions` API actions so users can move issues (`To Do` -> `In Progress` -> `Done`), log billable Jira Worklogs directly from the ERP, and execute saved JQL filters interactively.

### 6.2 [Security & Compliance] Adopt Atlassian OAuth 2.0 (3LO) Instead of Static Personal API Tokens

Using one admin's Atlassian Email + API Token grants every Dash SaaS user identical Jira visibility—potentially exposing confidential Security or HR Jira projects. Migrate to Atlassian OAuth 2.0 (3LO) per-user authorization respecting native Jira Project Permission Schemes.

### 6.3 [Architecture & API] Add JQL Syntax Validation, Pagination, and Jira Webhook Event Listeners

Invalid JQL strings in System Setup should validate live against `/rest/api/3/jql/parse` before saving, large Jira boards must use cursor/offset pagination (`startAt`/`maxResults`), and Jira Webhooks should push sprint/issue status changes without full reloads.

### 6.4 [Master HRMS Integration] Connect Jira Sprints, Worklogs, and IT Service Management (JSM) to Master HRMS Payroll & Onboarding

In Master HRMS, tie Jira Worklogs to employee timesheets/overtime calculations, correlate Sprint velocity metrics with engineering performance reviews, and trigger Jira Service Management (JSM) IT provisioning tickets automatically on New Hire onboarding and Offboarding equipment return.
