# Microsoft To Do — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Microsoft To Do |
| **Full Marketplace Title** | Microsoft To Do – Dash SaaS Add-On |
| **SEO Positioning Headline** | Microsoft To Do Integration for Individual Task Lists |
| **Slug / Product ID** | `microsoft-to-do-dash-saas-add-on` (WP ID: `25192`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #321 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 August 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/microsoft-to-do-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/microsoft-to-do-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MicrosoftToDo |
| **Captured Media Assets** | 9 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 1087 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Microsoft To Do via Azure Portal Entra ID App Registration and Microsoft Graph OAuth tokens, empowering individuals and teams to organize Task Lists (respecting Microsoft's immutable system lists) and manage Tasks with priorities/importance, statuses, due dates, sub-tasks, and file attachments across three visual modes: sortable List View, card-based Grid View (with strikethrough completion), and monthly Calendar View. Priced at $39 (3 sales), it bridges personal Microsoft 365 daily task management into the ERP workspace.

### Primary Roles & Actors
- **Microsoft 365 / Azure AD Admin**
- **Individual Employee / Knowledge Worker**
- **Team Lead / Executive Assistant**

### Key Functional Capabilities
- Microsoft To Do System Setup > Configuration accepting Client ID, Client Secret, Tenant ID, copyable Redirect URL for Azure App Registration, and a dedicated Generate Token OAuth trigger
- Manage Lists CRUD table (No, List Name, Type, Owner, Action) enforcing Microsoft Graph list protection rules—preventing edit/deletion of default Tasks and Flagged Emails lists and preventing edits to shared lists
- To Do Task authoring dialog supporting Title, target List selection, Due Date, Importance/Priority (low to high), Status (not started, in progress, completed), Sub-tasks, and File attachments
- Multi-perspective task visualization supporting sortable List View (Title, List, Due Date, Created date, Importance, Status), Grid View cards (displaying completed task titles with strikethrough styling), and a monthly Calendar View
- Search bar and composite Filter drawer allowing users to filter tasks by Status or List with Apply

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup starts in the Azure Portal by registering an application, pasting the Redirect URL copied from WorkDo's Microsoft To Do System Setup > Configuration screen, and retrieving the Client ID, Client Secret, and Tenant ID. After saving those values inside Configuration, the user clicks Generate Token to complete Microsoft OAuth authorization and connect to Microsoft Graph To Do APIs. Under Manage Lists, users create custom task lists (while system-protected Tasks, Flagged Emails, and shared lists enforce read/edit restrictions). Under To Do Task, users click Create to add tasks assigned to any list with Due Date, Importance, Status, Sub-tasks, and file attachments, locate items via Search or Status/List Filters, and switch effortlessly between sortable List View, strikethrough-annotated Grid View cards, and a monthly Calendar View synced with Microsoft To Do.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Azure OAuth Token Generation | Admin enters Client ID, Client Secret, Tenant ID in Configuration and clicks Generate Token | Redirects through Microsoft Entra ID OAuth 2.0 authorize endpoint (using Tenant ID) and exchanges auth code for Microsoft Graph `Tasks.ReadWrite` access/refresh tokens | Stores active OAuth tokens and enables live synchronization with the authenticated user's Microsoft To Do lists and tasks |
| Protected List Management | User creates a custom list or inspects default Tasks, Flagged Emails, or Shared lists in Manage Lists | Calls Microsoft Graph `/me/todo/lists` and evaluates `wellknownListName` (`defaultList`, `flaggedEmails`) and `isOwner`/`isShared` flags | Renders all lists (No, List Name, Type, Owner) while disabling Edit/Delete on default system lists and disabling Edit on shared lists |
| Task, Sub-Task & Attachment Creation | User clicks Create on Manage Tasks, populates Title, List, Due Date, Importance, Status, Sub-tasks, and attachments, and submits | Invokes Microsoft Graph `/me/todo/lists/{id}/tasks` along with checklistItems and attachments endpoints | Syncs the task immediately to Microsoft To Do across desktop/mobile and displays it in List, Grid, and Calendar views |
| Multi-View Switching & Sorting/Filtering | User applies Status or List filters, sorts by Title/Due Date/Created, or switches between List, Grid, and Calendar views | Queries/sorts synchronized task records and maps due dates onto monthly calendar cells | Updates the UI cleanly—rendering sortable rows in List View, strikethrough completed titles on Grid View cards, or date-aligned items in Calendar View |


---

## 5. Changelog & Version History

- **Published:** 01 August 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Microsoft To Do Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Microsoft To-Do Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Per-User OAuth Delegation Instead of Shared Workspace Token**
   Microsoft To Do is inherently tied to an individual's personal mailbox (`/me/todo`). Generating a single workspace token inside System Setup shares one administrator's private personal tasks and Flagged Emails with all workspace users. Move Generate Token to each user's Personal Integrations profile with encrypted per-user refresh tokens.

2. **[Workflow & Automation] Support Recurring Tasks, Reminder Notifications, and Delta Graph Sync (`$delta`)**
   Microsoft Graph To Do natively supports `recurrence` patterns and `reminderDateTime`, plus `/delta` queries for lightweight incremental syncing. Add recurrence rules in the Create Task modal and use Graph delta tokens to avoid full list re-fetches.

3. **[UX & UI] Add Quick Inline Complete Checkbox and One-Click 'My Day' Focus Filter**
   Opening a full edit dialog just to mark a task complete creates friction. Add a single-click completion checkbox on List, Grid, and Calendar items (triggering immediate strikethrough animation) and a 'Due Today / Overdue' quick filter pill.

4. **[Master HRMS Integration] Push Actionable HRMS Approvals & Onboarding Checklist Items Directly into Employees' Microsoft To Do**
   In Master HRMS, automatically create Microsoft To Do tasks (with deep links back to Master HRMS) whenever a manager has a pending Leave/Expense approval, an employee must sign an HR policy or complete a performance self-review, or a new hire has Day-1 onboarding checklist steps—marking the To Do task complete automatically when resolved in HRMS.
