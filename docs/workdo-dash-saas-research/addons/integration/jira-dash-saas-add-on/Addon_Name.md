# Jira — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Jira |
| **Full Marketplace Title** | Jira – Dash SaaS Add-On |
| **SEO Positioning Headline** | Jira Integration for Software Issue and Sprint Tracking |
| **Slug / Product ID** | `jira-dash-saas-add-on` (WP ID: `24577`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #291 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 5 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/jira-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/jira-add-on-workdo-dash-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Jira |
| **Captured Media Assets** | 12 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1384 Words |

---

## 2. Core Add-On Function

Integrates Atlassian Jira Cloud/Server workspaces directly into WorkDo Dash SaaS via Email, Atlassian API Token, and Base URL, enabling engineering and delivery teams to manage Project Categories, custom JQL Filters, Projects (with Issue Type hierarchies and Project Lead metadata), Kanban and Scrum Boards, Sprints, Issues, and searchable Jira User directories from one unified ERP interface. Priced at $39 (5 sales), it bridges agile software development telemetry into business management dashboards.

### Primary Roles & Actors
- **Engineering / Delivery Manager**
- **Scrum Master / Agile Coach**
- **Software Developer / QA Engineer**
- **Workspace / Atlassian Administrator**

### Key Functional Capabilities
- Settings > Jira connectivity authenticating via Atlassian account Email, API Token (generated at `id.atlassian.com/manage-profile/security`), and Jira Base URL
- System Setup utilities for Manage Project Categories (Name, Description CRUD) and Manage Filters supporting custom Jira Query Language (JQL) statements
- Manage Projects lifecycle (Name, unique Project Key, Category, Description; table columns: No, Avatar, Name, Key, Private, Project Type) with a deep Project Details view exposing Style, Assignee Type, Simplified flag, Project Lead avatar/name, and Issue Types table (Icon, Name, Description, Type, Hierarchy Level)
- Manage Boards supporting both Kanban and Scrum boards (table: No, Avatar, Name, Type, Project Name, Project Key, Project Type, Private) with Board Details displaying an Issues table (Key, Summary, Status, Priority, Assignee, Reporter, Created) and Sprints tracking (ID, Name, State, Start Date, End Date)
- Users directory displaying Jira team members in visual Avatar/Name/Email cards with instant Name and Email search/filtering for issue assignment and sprint planning

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Projects` · `System Setup` · `Workflow` · `Lead`

---

## 3. High-Level Add-On Flow

Setup begins by generating an Atlassian API Token from `id.atlassian.com/manage-profile/security` and saving Email, API Token, and Jira Base URL under Settings > Jira. Admins then configure taxonomy under System Setup by creating Project Categories and reusable JQL Filters. Under Manage Projects, teams create or inspect projects (with unique Project Keys and categories), clicking Show to review lead details and Issue Type hierarchy levels (Epic, Story, Task, Subtask). Under Manage Boards, Scrum Masters create or open Kanban and Scrum boards; clicking View loads the board's Issues list (Key, Summary, Status, Priority, Assignee, Reporter, Created date) and Sprint schedule (ID, Name, State, Start/End dates). Meanwhile, the Users card directory lets leads filter teammates by Name or Email to streamline issue assignments and sprint staffing.

```mermaid
flowchart TD
  A["Configure Jira Email API Token and Base URL in Settings"] --> B["Define Project Categories and JQL Filters in System Setup"]
  B --> C["Manage Jira Projects and Inspect Issue Type Hierarchies"]
  C --> D["Create or Open Kanban and Scrum Boards"]
  D --> E["Track Issues Key Summary Status Priority and Sprints"]
  E --> F["Search Jira Users Card Directory for Sprint Planning"]
  F --> G["Synchronize Agile Project Progress with Atlassian Jira"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Atlassian Basic Auth Configuration | Admin saves Atlassian Email, API Token, and Jira Base URL in Settings > Jira | Authenticates HTTP Basic headers (`email:api_token`) against Jira Platform REST API v3 and Agile API v1 | Connects the workspace and populates System Setup, Projects, Boards, and Users sections from the remote Jira instance |
| Project Categories & JQL Filter Creation | Admin creates a Project Category or saves a Filter containing a JQL Query string | Submits `POST /rest/api/3/projectCategory` or `/rest/api/3/filter` with JQL validation against Jira | Lists the saved category or JQL filter (Name, Description, View/Edit/Delete) for reusable project grouping and querying |
| Project Lifecycle & Hierarchy Inspection | PM creates a project (Name, unique Key, Category, Description) or clicks Show on an existing project | Invokes Jira Project APIs and fetches project metadata (Style, Simplified, Private, Lead) plus Issue Type schemas with hierarchy levels | Renders the project detail header alongside the structured Issue Types table (Icon, Name, Description, Type, Hierarchy Level) |
| Board, Issue & Sprint Telemetry Load | User creates a Kanban/Scrum board or clicks View on a board row | Queries Jira Agile API (`/rest/agile/1.0/board/{id}/issue` and `/sprint`) for issues and active/closed sprints | Displays board identity metadata alongside full Issues (Key, Summary, Status, Priority, Assignee, Reporter, Created) and Sprints (ID, Name, State, Start/End Date) tables |
| User Card Directory Filtering | Lead filters the Users screen by Name or Email | Queries/filters synchronized Jira user accounts matching the entered search criteria | Displays responsive user cards with avatar, name, and email to assist sprint staffing and assignment |


---

## 5. Changelog & Version History

- **Published:** 09 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.5` | July 14th 2025 | Added | Add-on : Jira Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Enable Interactive Issue Creation, Workflow Transitions, and Jira Worklog Sync**
   The current board View renders Issues in a table without documented drag-and-drop status transitions or time logging. Implement Jira `transitions` API actions so users can move issues (`To Do` -> `In Progress` -> `Done`), log billable Jira Worklogs directly from the ERP, and execute saved JQL filters interactively.

2. **[Security & Compliance] Adopt Atlassian OAuth 2.0 (3LO) Instead of Static Personal API Tokens**
   Using one admin's Atlassian Email + API Token grants every Dash SaaS user identical Jira visibility—potentially exposing confidential Security or HR Jira projects. Migrate to Atlassian OAuth 2.0 (3LO) per-user authorization respecting native Jira Project Permission Schemes.

3. **[Architecture & API] Add JQL Syntax Validation, Pagination, and Jira Webhook Event Listeners**
   Invalid JQL strings in System Setup should validate live against `/rest/api/3/jql/parse` before saving, large Jira boards must use cursor/offset pagination (`startAt`/`maxResults`), and Jira Webhooks should push sprint/issue status changes without full reloads.

4. **[Master HRMS Integration] Connect Jira Sprints, Worklogs, and IT Service Management (JSM) to Master HRMS Payroll & Onboarding**
   In Master HRMS, tie Jira Worklogs to employee timesheets/overtime calculations, correlate Sprint velocity metrics with engineering performance reviews, and trigger Jira Service Management (JSM) IT provisioning tickets automatically on New Hire onboarding and Offboarding equipment return.
