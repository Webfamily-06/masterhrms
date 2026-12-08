# Microsoft To Do — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/microsoft-to-do-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Microsoft To Do – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage tasks and workflows using Microsoft To Do in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/microsoft-to-do-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MicrosoftToDo |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 1087 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Account, System Setup |
| **Detected UI Actions** | Generate, Create, List View, Grid View, Kanban, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup starts in the Azure Portal by registering an application, pasting the Redirect URL copied from WorkDo's Microsoft To Do System Setup > Configuration screen, and retrieving the Client ID, Client Secret, and Tenant ID. After saving those values inside Configuration, the user clicks Generate Token to complete Microsoft OAuth authorization and connect to Microsoft Graph To Do APIs. Under Manage Lists, users create custom task lists (while system-protected Tasks, Flagged Emails, and shared lists enforce read/edit restrictions). Under To Do Task, users click Create to add tasks assigned to any list with Due Date, Importance, Status, Sub-tasks, and file attachments, locate items via Search or Status/List Filters, and switch effortlessly between sortable List View, strikethrough-annotated Grid View cards, and a monthly Calendar View synced with Microsoft To Do.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register App in Azure Portal with WorkDo Redirect URL"] --> B["Save Client ID Secret Tenant ID and Click Generate Token"]
  B --> C["Manage Lists Create Custom Lists Respecting Default Locks"]
  C --> D["Create To Do Task with Priority Status Sub-Tasks and Files"]
  D --> E{"Choose Visualization Mode"}
  E -->|"Table"| F["Sort and Filter Tasks in List View"]
  E -->|"Cards"| G["Inspect Cards with Strikethrough Done State in Grid View"]
  E -->|"Schedule"| H["Review Due Dates Across Monthly Calendar View"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Azure OAuth Token Generation | Admin enters Client ID, Client Secret, Tenant ID in Configuration and clicks Generate Token | Redirects through Microsoft Entra ID OAuth 2.0 authorize endpoint (using Tenant ID) and exchanges auth code for Microsoft Graph `Tasks.ReadWrite` access/refresh tokens | Stores active OAuth tokens and enables live synchronization with the authenticated user's Microsoft To Do lists and tasks |
| Protected List Management | User creates a custom list or inspects default Tasks, Flagged Emails, or Shared lists in Manage Lists | Calls Microsoft Graph `/me/todo/lists` and evaluates `wellknownListName` (`defaultList`, `flaggedEmails`) and `isOwner`/`isShared` flags | Renders all lists (No, List Name, Type, Owner) while disabling Edit/Delete on default system lists and disabling Edit on shared lists |
| Task, Sub-Task & Attachment Creation | User clicks Create on Manage Tasks, populates Title, List, Due Date, Importance, Status, Sub-tasks, and attachments, and submits | Invokes Microsoft Graph `/me/todo/lists/{id}/tasks` along with checklistItems and attachments endpoints | Syncs the task immediately to Microsoft To Do across desktop/mobile and displays it in List, Grid, and Calendar views |
| Multi-View Switching & Sorting/Filtering | User applies Status or List filters, sorts by Title/Due Date/Created, or switches between List, Grid, and Calendar views | Queries/sorts synchronized task records and maps due dates onto monthly calendar cells | Updates the UI cleanly—rendering sortable rows in List View, strikethrough completed titles on Grid View cards, or date-aligned items in Calendar View |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Microsoft To Do Integration is a productivity tool that connects your Add-On with Microsoft’s To Do service, allowing you to manage tasks, lists, and schedules directly from your platform. This integration enables you to create and organize task lists, manage individual tasks with importance levels and due dates, add subtasks, and attach files. The system works by setting up a secure OAuth 2.0 connection with Microsoft through Azure configuration, then syncing your Microsoft To Do account to access all your lists and tasks within your current system.

### How to Install the Add-On?

To Set Up the Microsoft To Do Add-On, you can follow this link: Setup Add-On.

### How To Use Microsoft To Do Add-On?


#### Manage Configuration

- To set up Microsoft To Do integration, navigate to Microsoft To Do System Setup and then go to Configuration. Enter your Client ID and Client Secret, or Tenant ID in the provided fields.
- Copy the Redirect URL from your system and add it to your Azure portal Register Application.
- To generate the required credentials, follow these steps:
  - Register Application in Azure
  -   - Log in to the Azure Portal
  -   - Go to Microsoft Entra ID → App registrations
  -   - Click + New Registration
  -   - Fill in:
  -   -   - Name: e.g., Microsoft To Do Integration
  -   -   - Under Supported account types – select: Accounts in any organisational directory (Any Microsoft Entra ID tenant – Multitenant) and personal Microsoft accounts (e.g., Skype, Xbox)
  -   -   - Redirect URI: Paste the redirect URI from your system
  -   - Click Register
  - Generate Client Secret
  -   - Go to Certificates & Secrets
  -   - Click + New client secret
  -   - Set description and expiration
  -   - Click Add
  -   - Copy the Secret Value (you won’t see it again!), for Secret ID
  -   - Copy the Application (client) ID from the overview page, for Client ID
  - Add Required API Permissions
  -   - Navigate to API permissions
  -   - Click + Add a Permission
  -   - Select Microsoft Graph → Delegated permissions:
  -   - Add the following permissions:
  -   -   - Tasks.Read – Read all tasks.
  -   -   - Tasks.ReadWrite – Create, read, update, and delete tasks.
  -   -   - offline_access – Maintain access to data when the user is not online.
  -   -   - User.Read – Sign in and read the user profile.
  -   - After adding, click “Grant admin consent” for your organization.

- **UI Screenshot:** `microsoft-to-do-dash1.webp` — Microsoft To Do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash1.webp))

- After saving the credentials in your system, click the Generate Token button to sync with your Microsoft account. Once connected, you can access To Do Lists, Tasks, Sub Tasks, and attachments directly in your system.

#### Manage Lists

- To create a new list, click the “Create” button on the Lists page. Enter the List Name and click Create, or click Cancel to close the dialog.
- The list page displays all your lists with columns showing No, List Name, Type, Owner, and Action. You can edit any list to change its name or delete lists you no longer need.

- **UI Screenshot:** `microsoft-to-do-dash2.webp` — Microsoft To Do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash2.webp))

- Note: The default Tasks and flagged Email Lists cannot be edited or deleted, and shared lists cannot be edited.

#### To Do Task

- To create a new task, click the “Create” button on the Manage Tasks page. A Create Task dialog will appear. Enter the Title for the task. Select a List from the available lists created in the Lists section. Set the Due Date for when the task should be completed. Choose the Importance level by selecting Low, Normal, or High. Write a Description to provide more details about the task.
- Use the search bar to find the specific data from the list. Click the filter button to apply filtering data, including selecting the Status or list, then click the Apply button to filter the data or the Clear button to reset it. You can switch between List View, Grid View, Kanban View, and Calendar View using the view toggle icons at the top right of the page.
- The List View displays all tasks in a table showing the Title, List, Due Date, Created date, Importance, and Status. The Title, Due Date, and Created columns support sorting. Each task row has action icons, including Mark as Completed to finish the task, View to see full task details, Edit to modify the task, and Delete to remove it. The page displays a results count and pagination controls at the bottom.
- The Grid View displays all tasks as cards. Each card shows the task Title, List, Created Date, Due Date, Importance, and Status. Completed task titles appear with a strikethrough. Each card includes action icons for Mark as Completed, View, Edit, and Delete. Pagination and results count are shown at the bottom.

- **UI Screenshot:** `microsoft-to-do-dash3.webp` — Microsoft To Do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash3.webp))

- The Kanban View organizes tasks into five status-based columns: Not Started, In Progress, Waiting on Others, Deferred, and Completed. Each column header displays the column name along with the total count of tasks in that status. You can click the “Create” button on any column header to add a new task directly to that status. Each task card displays the task title, Importance badge, List name, and Due Date.

- **UI Screenshot:** `microsoft-to-do-dash4.webp` — Microsoft To Do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash4.webp))

- The Calendar View displays tasks organized by their due dates across a monthly calendar. Use the left and right arrow buttons to navigate between months, or click the Today button to return to the current date. You can switch between Month, Week, and Day views using the toggle at the top right of the calendar. Tasks appear as colored pills on their respective dates in the calendar grid. An All Tasks panel on the right side of the page lists all tasks showing the title, Importance badge, Status badge, List name, and Due Date for quick reference.

- **UI Screenshot:** `microsoft-to-do-dash5.webp` — Microsoft To Do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash5.webp))

- When you click View on any task, a task detail modal opens, displaying the task title along with the Status badge, Importance badge, and List name at the top. The modal contains three tabs: Details, Subtasks, and Attachments.
- The Details tab shows the Due Date, Created date, and Description of the task. The Subtasks tab displays a Progress bar showing the percentage of subtasks completed, along with the count, and lists each subtask with a checkbox. Completed subtasks appear with a strikethrough. You can add new subtasks using the “Add a subtask…” input field at the bottom. The Attachments tab allows you to manage files attached to the task.

- **UI Screenshot:** `microsoft-to-do-dash6.webp` — Microsoft To Do ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash6.webp))

- The data that you create in Microsoft To-Do will be visible on our platform, and the data created on our platform will be visible on Microsoft To-Do in real-time.


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 9 product screenshots and 6 documentation images, Microsoft To Do boasts one of the most versatile task UX layouts in Batch 6—offering three full task views (sortable table List View, strikethrough-aware Grid View cards, and monthly Calendar View) plus an explicit Tenant ID configuration field (a notable improvement over WorkDo's OneNote add-on) and clear UI guardrails protecting Microsoft's non-editable system/shared lists.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Configuration | `microsoft-to-do-dash1.webp` | Microsoft To Do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash1.webp) |
| 2 | Manage Lists | `microsoft-to-do-dash2.webp` | Microsoft To Do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash2.webp) |
| 3 | To Do Task | `microsoft-to-do-dash3.webp` | Microsoft To Do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash3.webp) |
| 4 | To Do Task | `microsoft-to-do-dash4.webp` | Microsoft To Do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash4.webp) |
| 5 | To Do Task | `microsoft-to-do-dash5.webp` | Microsoft To Do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash5.webp) |
| 6 | To Do Task | `microsoft-to-do-dash6.webp` | Microsoft To Do | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/microsoft-to-do-dash/microsoft-to-do-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 August 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Microsoft To Do Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Microsoft To-Do Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Per-User OAuth Delegation Instead of Shared Workspace Token

Microsoft To Do is inherently tied to an individual's personal mailbox (`/me/todo`). Generating a single workspace token inside System Setup shares one administrator's private personal tasks and Flagged Emails with all workspace users. Move Generate Token to each user's Personal Integrations profile with encrypted per-user refresh tokens.

### 6.2 [Workflow & Automation] Support Recurring Tasks, Reminder Notifications, and Delta Graph Sync (`$delta`)

Microsoft Graph To Do natively supports `recurrence` patterns and `reminderDateTime`, plus `/delta` queries for lightweight incremental syncing. Add recurrence rules in the Create Task modal and use Graph delta tokens to avoid full list re-fetches.

### 6.3 [UX & UI] Add Quick Inline Complete Checkbox and One-Click 'My Day' Focus Filter

Opening a full edit dialog just to mark a task complete creates friction. Add a single-click completion checkbox on List, Grid, and Calendar items (triggering immediate strikethrough animation) and a 'Due Today / Overdue' quick filter pill.

### 6.4 [Master HRMS Integration] Push Actionable HRMS Approvals & Onboarding Checklist Items Directly into Employees' Microsoft To Do

In Master HRMS, automatically create Microsoft To Do tasks (with deep links back to Master HRMS) whenever a manager has a pending Leave/Expense approval, an employee must sign an HR policy or complete a performance self-review, or a new hire has Day-1 onboarding checklist steps—marking the To Do task complete automatically when resolved in HRMS.
