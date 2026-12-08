# Planning — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/planning-module-detailed-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Planning Module – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage business planning workflows in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/planning-module-detailed-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 1384 words |
| **Embedded Workflow Screenshots** | 9 images |
| **Cross-Module References** | Project, Projects, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, View, Download, Grid View, Kanban |

---

## 2. End-to-End Functional Flow Explanation

Administrators configure System Setup by defining Categories, ordered workflow Stages, and Status options. Strategy leads then create time-bound Challenges specifying name, category, End Date/Time, and Position (Ongoing, OnHold, Finished). Before a Challenge's deadline expires, initiative owners create linked Strategic Charters assigning users, roles, status, stage, thumbnail, attachments, organizational effects, and goal descriptions. Teams collaborate via the sectioned View Charter Details page (with inline per-section Edit buttons) and manage portfolio execution across List, Grid, drag-and-drop stage Kanban, and Challenge-parented Tree views.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Categories, Stages & Statuses in System Setup"] --> B["Create Time-Bound Challenge with End Date & Position"]
  B --> C{"Current Date Within Challenge End Date?"}
  C -->|"No"| D["Block Charter Creation for Expired Challenge"]
  C -->|"Yes"| E["Create Strategic Charter with Users, Roles, Effects & Goals"]
  E --> F["Collaborate via Sectioned Detail View & Attachments"]
  F --> G["Track Across List, Grid, Drag-Drop Kanban & Challenge Tree Views"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| System Setup Master Configuration | Admin creates Categories, Stages, and Statuses under Planning System Setup. | Persists shared strategic taxonomies exposed via relational dropdowns to Challenges, Charters, and all 7 dependent strategy add-ons. | Configured Stages immediately render as Kanban board columns, and Categories/Statuses populate creation forms platform-wide. |
| Challenge Deadline Enforcement | User opens Create Charter and selects a Challenge from the dropdown. | Evaluates server/client timestamp against the selected Challenge's End Date/Time boundary. | Permits charter creation for active challenges within window, or restricts/blocks creation if the current date has passed the Challenge End Date. |
| Sectioned Charter Editing & Attachments | Collaborator opens View Charter Details and clicks Edit on Organisational Effects, Goal Description, Description, or Attachments. | Updates targeted charter attributes and persists uploaded document attachments without overwriting unrelated charter sections. | Detail view refreshes the modified section inline with download links for newly attached files. |
| Kanban Drag-and-Drop & Tree Switching | Strategy owner drags a Charter card across stage columns in Kanban View or switches to Tree View. | Updates the Charter's Stage foreign key via async mutation and recalculates per-stage counts, or builds parent-Challenge -> child-Charter hierarchy. | Card relocates with updated stage badge and counter, while Tree View groups all charters visually under their parent Challenge headers. |


### Documented Data Table Schemas
- **Columns:** Category Name and Action
- **Columns:** Stage Name and Action
- **Columns:** Name, Category, End Date, Position, and Action
- **Columns:** Thumbnail Image (visual identification), Name, Status (from System Setup), Stage (from System Setup), Challenge , Users , Roles , Rating (for performance tracking), and Action


### Documented Lifecycle & Status Transitions
- Stage from their respective dropdowns (both lists are automatically populated from your System Setup configurat

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Planning is a comprehensive project management software designed to help organizations structure and track their strategic initiatives. The system operates through interconnected sections that work together to provide complete project oversight. Users start by setting up foundational elements like Categories, Stages, and Status options in the System Setup section. These elements then feed into the Challenges section, where you can create time-bound objectives with specific categories and positions. Finally, the Charters section allows you to develop detailed project plans that are linked to specific challenges, complete with team assignments, documentation, and multiple viewing options including grid, kanban, and tree structure views for flexible project visualization and management.

### How to Install the Add-On?

To Set Up the Planning Add-On, you can follow this link: Setup Add-On.

### How To Use The Planning Add-On ?


#### System Setup

- The System Setup section provides the foundation for the entire Planning software by allowing you to configure the basic building blocks that will be used throughout other sections. This setup must be completed first as other sections depend on these configurations.

- To create a new Category, click the “Create” button at the top of the categories page. Enter the Category Name in the input field provided. Categories serve as classification systems that will be used to organize challenges and charters throughout the software.
- The list page displays all categories in a table format with columns for Category Name and Action. In the Action column, you can Edit existing categories to modify their names or Delete categories that are no longer needed. However, be cautious when deleting categories as they may be referenced in other sections.

- **UI Screenshot:** `planning-dash1.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash1.webp))

##### Stages

- To add a new Stage, click the “Create” button on the stages page. Fill in the Stage Name in the single input field available. Stages represent different phases or milestones in your project workflow and will be used to track progress in the Charters section.
- The list page shows all stages with columns for Stage Name and Action. The Action column provides Edit and Delete options for managing existing stages. Consider the workflow sequence when creating stages as they will help track project progression.

- **UI Screenshot:** `planning-dash2.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash2.webp))

##### Status

- To create a new Status, click the “Create” button at the top of the status page. Enter the Status Name in the provided input field. Status options define the current state of your charters and help in tracking project health and progress.
- The list page displays all status entries in a table with Status Name and Action columns. Use the Action column to Edit status names or Delete status options that are no longer relevant. Ensure you have adequate status options to cover all possible project states before proceeding to other sections.

- **UI Screenshot:** `planning-dash3.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash3.webp))

#### Manage Challenges

- The Challenges section allows you to create time-bound objectives that serve as the foundation for your project charters. Each challenge represents a significant goal or problem that needs to be addressed within a specific timeframe.
- To create a new Challenge, click the “Create” button. Fill out the comprehensive form starting with the Challenge Name, which should clearly describe the objective. Select a Category from the dropdown menu (this list is automatically populated from the categories you created in System Setup).
- Set the End Date/Time to establish a clear deadline for the challenge. Choose the Position from three options: Ongoing (currently active), OnHold (temporarily paused), or Finished (completed). Add detailed Explanation to provide context and background information about the challenge. Finally, include any relevant Notes for additional comments or instructions.
- The list page provides powerful filtering capabilities to help you manage multiple challenges effectively. Use the Position filter to view only Ongoing, OnHold, or Finished challenges, and apply the Category filter to focus on specific types of challenges.
- The table displays essential information with columns for Name, Category, End Date, Position, and Action. In the Action column, you can View to see full challenge details, Edit to modify challenge information, or Delete to remove challenges that are no longer relevant. The filtering system makes it easy to track challenge progress and manage workload across different categories and timeframes.

- **UI Screenshot:** `planning-dash4.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash4.webp))

#### Manage Charters

- To create a new Charter, click the “Create” button and complete the extensive form with all required information. Start with the Charter Name that clearly identifies the project.
- Select a Challenge from the dropdown menu, but note the important restriction: charters cannot be created if the current date is greater than Challenge End Date, ensuring all charters remain aligned with active or future challenges. Upload a Thumbnail Image to provide visual identification for the charter, and Upload Video content for detailed explanations or presentations.
- Select the appropriate Status and Stage from their respective dropdowns (both lists are automatically populated from your System Setup configurations). Choose relevant Users from the Users Table to assign team members, and select a Role from the Roles Table to define responsibilities.
- Fill in the Description field with comprehensive project details, specify Organisational Effects to document expected impact, provide a clear Goal Description outlining objectives, and add Notes for any additional information. You can also attach supporting documents through the Attachments feature.
- The detailed table view displays comprehensive information with columns for Thumbnail Image (visual identification), Name, Status (from System Setup), Stage (from System Setup), Challenge , Users , Roles , Rating (for performance tracking), and Action.
- The Action column provides four powerful options: View to see complete charter details, Edit to modify charter information, and Delete to remove charters that are no longer needed.
- This flexibility in viewing and managing charters ensures that teams can work in their preferred style while maintaining complete project oversight.

- **UI Screenshot:** `planning-dash5.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash5.webp))

#### View Charter Details

- When you click the “View” button from the Action column, you access the comprehensive detailed charter view that displays all information about a specific charter. This view is organized into several sections for easy navigation and management.
- The General Details section shows the basic charter information including name, status, stage, assigned users, and roles. You can review all the fundamental project information at a glance.
- In the Description section, you can view the current project description and add additional details using the “Edit” button, the Attachments section displays all files associated with the charter, To view attachments, click the ‘View’ icon. If you want to download an image or file, click the ‘Download’ icon.
- The Organisational Effects section shows the documented impact of the charter on your organization. Use the “Edit” button to include additional organizational effects, the Goal Description section presents the charter’s objectives and allows you to add more detailed goal descriptions using the “Edit” button.
- The Notes section displays all project notes and provides an “Edit” button for including additional observations, reminders, or important information that doesn’t fit in other categories.
- Finally, the Comments section allows team collaboration through written communication. You can write comments about the charter’s progress, ask questions, or provide updates. This section also includes the ability to upload attachments directly with your comments, making it easy to share files while discussing specific aspects of the project.

- **UI Screenshot:** `planning-dash6.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash6.webp))

#### Grid View

- The GridView displays Charters in a visual card-based layout, making it easier to browse through multiple projects at once. Each charter appears as a card showing the thumbnail image, name, and key information for quick identification.
- Each card in the grid view shows the current status, stage, challenges, and rating.
- Action options are available on each card including View to see complete details, Edit to modify the charter, and Delete to remove the charter. This grid format is particularly useful when you need to compare multiple charters visually or when managing a large number of projects across different categories and stages.

- **UI Screenshot:** `planning-dash7.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash7.webp))

#### Kanban View

- The list page offers exceptional flexibility with multiple viewing options to suit different management styles and needs. Click the “Kanban View” button to enable drag and drop functionality, allowing you to move charters between different stages or statuses by simply dragging them across the board.
- You can see the view, edit and delete the model whenever you want.

- **UI Screenshot:** `planning-dash8.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash8.webp))

#### Tree View

- Select the “Tree View” button to see charters organized hierarchically based on their associated challenges, providing a clear picture of how projects relate to overarching objectives.
- This organizational structure helps you understand the relationship between different challenges and their corresponding strategic models, making it easier to manage complex projects with multiple interconnected business objectives.

- **UI Screenshot:** `planning-dash9.webp` — planning ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash9.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (9 screenshots)

> [!TIP]
> **Visual UX Review:** Shown across 9 documentation images and 7 product screenshots, Planning establishes a cohesive multi-view blueprint reused across the entire WorkDo strategy suite: a clean top toolbar toggling between List, Grid, Kanban, and Tree views, a dense detail view with collapsible/inline-editable sections (General, Description, Attachments, Organisational Effects, Goal Description), and blue parent-Challenge header bars in Tree View.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Setup | `planning-dash1.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash1.webp) |
| 2 | Stages | `planning-dash2.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash2.webp) |
| 3 | Status | `planning-dash3.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash3.webp) |
| 4 | Manage Challenges | `planning-dash4.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash4.webp) |
| 5 | Manage Charters | `planning-dash5.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash5.webp) |
| 6 | View Charter Details | `planning-dash6.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash6.webp) |
| 7 | Grid View | `planning-dash7.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash7.webp) |
| 8 | Kanban View | `planning-dash8.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash8.webp) |
| 9 | Tree View | `planning-dash9.webp` | planning | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/planning-dash/planning-dash9.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 22 May 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Planning Add-on : Planning Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Planning Add-on : Planning Updated
- **v4.2** (May 27th 2024) [Added]: Add-on : Planning Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Consolidate Strategy Frameworks into Plugin Templates Under One Planning Engine

Instead of shipping 7 separate paid clone modules that duplicate List/Grid/Kanban/Tree CRUD tables, refactor Planning into a unified Strategic Canvas platform where SWOT, PESTEL, Business Model, and 7-S are composable JSON-schema templates attached to the same Challenge.

### 6.2 [Workflow & Automation] Graceful Challenge Extensions, Approval Gates & Charter-to-Project Conversion

Replace hard binary blocking past Challenge End Date with admin-overridable extension requests, add stage-gate sign-offs before advancing Kanban stages, and add a 'Convert Charter to Project' button that spawns live Tasks and milestones.

### 6.3 [UX & UI] Executive Strategy Portfolio Roadmap & Cross-Framework Traceability

Provide a Gantt/timeline roadmap plotting Challenges against Charters and linked framework models, plus side-by-side comparison and PDF board-pack export combining multiple frameworks under one Challenge.

### 6.4 [Security & Compliance] Version History Snapshots & Granular Charter Visibility Controls

Add document versioning with diff tracking whenever Organisational Effects or Goals are edited, and enforce confidential-initiative ACLs so M&A or restructuring charters remain visible only to explicitly assigned Users and Roles.

### 6.5 [Master HRMS Integration] Cascade Strategic Charters into Departmental OKRs & Workforce Plans

Link Master HRMS Performance Goals/OKRs directly to active Planning Challenges and Charters so every department head and employee can trace how quarterly individual objectives roll up into corporate strategic initiatives.
