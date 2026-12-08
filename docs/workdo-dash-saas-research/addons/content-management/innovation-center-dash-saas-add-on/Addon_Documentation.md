# Innovation Center — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/innovation-center-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Innovation Center – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage innovation projects, ideas, and research activities in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/innovation-center-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InnovationCenter |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 1199 words |
| **Embedded Workflow Screenshots** | 10 images |
| **Cross-Module References** | System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, Search, View, Submit, Filter, Kanban, Grid View |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup where administrators configure Innovation Categories, Workflow Stages (e.g., Ideation, Evaluation, Development, Implementation), and color-coded Statuses. Program managers then launch campaigns in Manage Challenges / Upcoming Challenges by setting Challenge Name, End Date, Position (OnGoing, OnHold, Finished), Category (or inline Create category), Explanation, and Notes—tracked via four summary KPI cards. Employees submit ideas under New Creativity (or directly from a Challenge row's Create Creativity shortcut), choosing the parent Challenge, Stage, Status, visibility Users/Roles, description, banner image/video, and multiple file attachments. Evaluators and teams then review, rate, comment on, and advance ideas across List View, Visual Grid Gallery, Drag-and-Drop Kanban View, and Hierarchical Tree View.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Categories, Stages & Color-Coded Statuses in Setup"] --> B["Launch Innovation Challenge with End Date, Category & Position"]
  B --> C["Track Active Campaigns via 4 Challenge KPI Cards"]
  C --> D["Employee Submits Creativity: Banner Media, Attachments & Visibility"]
  D --> E["Explore Ideas in List, Visual Grid Gallery or Hierarchical Tree View"]
  D --> F["Drag & Drop Creativity Cards Across Stages in Kanban View"]
  F --> G["Evaluators Rate Ideas, Post Comments & Review Detail Page"]
  G --> H["Advance Top Concepts from Ideation to Implementation"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Taxonomy Setup Persistence | Admin creates Categories, Stages, and color-coded Statuses in System Setup | Persists lookup metadata for challenge grouping, stage columns, and status badge colors | Populates Challenge and Creativity dropdowns and dynamically renders stage columns in Kanban View |
| Challenge Campaign Creation & KPI Rollup | Manager creates a Challenge with Name, End Date, Position (OnGoing/OnHold/Finished), and Category | Saves campaign record and recalculates counts grouped by Position | Updates the 4 summary cards (Total, OnGoing, OnHold, Finished), lists the challenge in the table, and exposes a 'Create Creativity' row shortcut |
| Creativity Submission & Visibility Scoping | Contributor submits a Creativity linked to a Challenge with banner media, attachments, and selected Users/Roles | Stores idea record, media uploads, initial Stage/Status, and user/role visibility ACLs | Publishes the card across List View, Grid Gallery, Kanban column, and Tree View exclusively to permitted Users and Roles |
| Kanban Stage Drag-and-Drop | Evaluator drags a Creativity card from one stage column (e.g., Ideation) to another (e.g., Evaluation) | Updates the Creativity's stage_id in the database and logs the workflow progression | Persists the new column placement across Kanban, List, and Tree views immediately |
| Hierarchical Tree & Detailed Idea Inspection | User switches to Tree View or clicks View on a Creativity | Groups Creativities hierarchically under parent Challenges/Categories or loads General media banner, Description, attachments, and Rating widgets | Renders expandable Challenge-to-Idea hierarchy or full multimedia evaluation sheet |


### Documented Data Table Schemas
- **Columns:** Challenge Name, Category, End Date, and Position
- **Columns:** Thumbnail Image, Creativity Name, Status, Stage, Challenge, Users, Role, and Rating


### Documented Lifecycle & Status Transitions
- status from the dropdown loaded from System Setup Status, and pick the stage from the dropdown loaded from Syste

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Innovation Center is a comprehensive platform designed to manage innovation processes within organizations. The system allows users to set up foundational elements like categories, stages, and statuses, create and manage innovation challenges, and develop creative solutions. The platform provides multiple viewing options including grid, kanban, and tree views to help users organize and track their innovation initiatives effectively. The system is built with interconnected modules where System Setup provides the foundation for managing challenges and creativity submissions.

### How To Install the Add-On?

To Set Up the Innovation Center Add-On, you can follow this link: Setup Add-On.

### How to Use The Innovation Center Add-On?


#### System Setup

- To create a new category, click the “Create” button at the top of the categories page. Enter a category name in the required field. The list page displays all categories in a table format with the Category Name column.
- Available actions for each category include Edit to modify the category name and Delete to remove the category from the system.

- **UI Screenshot:** `innovation-center-dash1.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash1.webp))

##### Manage Challenges

- To create a new challenge, click the “Create” button on the Manage Challenges page. Enter a Challenge Name, and select an End Date. Select a Position from the dropdown (OnGoing, OnHold, or Finished).
- Optionally select a Category, or click “Create category” to add a new one on the spot. Enter an Explanation and Notes for the challenge. Click “Create” to save the challenge or “Cancel” to discard it.
- The Manage Challenges page displays four summary cards at the top: Total Challenges, OnGoing, OnHold, and Finished, showing the count for each.
- Below the summary cards, use the Search bar to find a challenge by name, filter by Category using the “All Categories” dropdown, or filter by a specific date range. Click “Apply” to run the filter or “Clear” to reset it. You can also adjust how many results are shown per page.
- Use the All, OnGoing, OnHold, and Finished tabs to quickly switch between challenges by their current status.
- The table lists each challenge with its Challenge Name, Category, number of Creativities, End Date, Position, and Actions.
- In the Actions column, click the Add Creativity option to open the Create Creativity page, or click the View Creativities option to go to the Manage Creativities page. The View option to see a challenge’s full details, the Edit option to modify it, and the Delete option let you trash it.
- Note that Finished challenges only show the View Creativities, View and Delete actions; the Add Creativity and Edit options are not available once a challenge is marked Finished.

##### Stages

- To add a new stage, click the “Create” button on the stages page. Fill in the stage name in the name field and click “Submit” to create the stage.
- The list page shows all stages with the Stage Name column displayed in a table format. Row actions available include Edit to update the stage name and Delete to remove the stage.

- **UI Screenshot:** `innovation-center-dash2.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash2.webp))

##### Status

- To create a new status, click the “Create” button at the top of the status page. Enter the status name in the name field and select the color and click “Submit” to add the status.
- The list page presents all statuses in a table with the Status Name column and Color column.
- Available actions for each status are Edit to modify the status name and Delete to remove it from the system.

- **UI Screenshot:** `innovation-center-dash3.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash3.webp))

#### Upcoming Challenges

- To create a new challenge, click the “Create” button on the upcoming challenges page. Enter the challenge name, select a category from the dropdown which loads from System Setup Categories, set the end date and time when the challenge will conclude, and select the position(OnGoing,OnHold,Finished) for display ordering. You can optionally add an explanation to provide additional context and include internal notes related to the challenge.
- The list page displays challenges in a table with columns for Challenge Name, Category, End Date, and Position. You can filter challenges by Position showing OnGoing, OnHold, or Finished status, and by Category using the categories from system setup, and by start date & end date.

- **UI Screenshot:** `innovation-center-dash4.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash4.webp))

- Available buttons include Search, Filter, Add. Row actions include Create Creativity which provides a shortcut to create a creativity linked to that specific challenge, View button to specific challenge creativities, Edit button to modify challenge information, and Delete button to remove the challenge. The created challenges will be added into specific creativities.

- **UI Screenshot:** `innovation-center-dash5.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash5.webp))

#### New Creativity

- To create a new creativity, click the “Create” button on the creativity page. Enter the creativity name, select a challenge from the dropdown which loads from Upcoming Challenges, choose the banner type between Image or Video, select the status from the dropdown loaded from System Setup Status, and pick the stage from the dropdown loaded from System Setup Stages.
- Set the visibility by selecting users and roles who can view this creativity, provide a detailed description of the idea, upload multiple attachments including images and documents, describe the organizational effects and business impact, outline the goal description and objectives, and add any internal notes.
- The list page shows creativities in a table with columns for Thumbnail Image, Creativity Name, Status, Stage, Challenge, Users, Role, and Rating. Available buttons include Search, Filter, Add, Grid view, Kanban view, and Tree view. Row actions include Show which opens a detailed view page, Edit to modify creativity details, and Delete to remove the creativity.

- **UI Screenshot:** `innovation-center-dash6.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash6.webp))

- When you click the View button, the detailed view page displays several sections including General which shows the banner image or video and key creativity details, Description section, Attachments area, Organizational Effects information, Goal Description details, Notes section, and Comments area for collaboration.

- **UI Screenshot:** `innovation-center-dash7.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash7.webp))

#### Grid View

- Grid View displays all creativities in a card-based layout with visual thumbnails. Each creativity appears as an individual card showing the title, a preview image, brief description, and key details like creator information.
- This view is organized in a grid format across the screen, making it easy to browse through multiple creativities at once. You can see different categories like Market Research, Business Plan, Testing and Quality Assurance, and Marketing and Promotion displayed as separate cards. This visual approach helps users quickly scan through ideas and identify interesting concepts based on their thumbnails and titles.

- **UI Screenshot:** `innovation-center-dash8.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash8.webp))

#### Kanban View

- Kanban View organizes creativities into columns based on their current stage or status in the innovation process. Each column represents a different workflow stage, and creativities appear as cards within these columns.
- Users can drag and drop cards between columns to update the status or move creativities through different phases of development.
- This view is particularly useful for tracking the progress of ideas through various stages like ideation, evaluation, development, and implementation. The visual workflow makes it easy to see bottlenecks and manage the innovation pipeline.

- **UI Screenshot:** `innovation-center-dash9.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash9.webp))

#### Tree View

- Tree View presents creativities in a hierarchical, nested structure under their respective challenges or categories. This view shows the organizational relationship between challenges and the creativities submitted for each challenge.
- Creativities are grouped and displayed in an expandable tree format, allowing users to see how ideas are categorized and structured within the innovation system.
- This view is ideal for understanding the relationship between different challenges and their associated creative solutions, making it easier to navigate through organized innovation campaigns or themed idea collections.

- **UI Screenshot:** `innovation-center-dash10.webp` — innovation center ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash10.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (10 screenshots)

> [!TIP]
> **Visual UX Review:** Showcased in 12 product screenshots and 10 documentation screenshots (updated in v7.9 and v8.3 for UI polish and RTL), Innovation Center offers one of the most versatile UI suites in Batch 4: 4 KPI cards on Manage Challenges, clean taxonomy tables in Setup, and a four-mode Creativity switcher (data table with thumbnail/rating columns, Pinterest-style Grid Gallery, drag-and-drop Kanban columns, and expandable Challenge-to-Idea Tree View) plus a media-rich Detail view.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Setup | `innovation-center-dash1.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash1.webp) |
| 2 | Stages | `innovation-center-dash2.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash2.webp) |
| 3 | Status | `innovation-center-dash3.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash3.webp) |
| 4 | Upcoming Challenges | `innovation-center-dash4.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash4.webp) |
| 5 | Upcoming Challenges | `innovation-center-dash5.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash5.webp) |
| 6 | New Creativity | `innovation-center-dash6.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash6.webp) |
| 7 | New Creativity | `innovation-center-dash7.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash7.webp) |
| 8 | Grid View | `innovation-center-dash8.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash8.webp) |
| 9 | Kanban View | `innovation-center-dash9.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash9.webp) |
| 10 | Tree View | `innovation-center-dash10.webp` | innovation center | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/innovation-center-dash/innovation-center-dash10.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Innovation Center Add-on : Innovation Center Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Innovation Center Add-on : Innovation Center Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Innovation Center Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] One-Click Idea-to-Project Conversion & Employee Recognition Rewards

Close the 'Idea to Project' promise by adding a 'Convert Approved Creativity to Project' action (auto-spawning a Project, initial milestones, and team members) and integrating winning ideas directly with Master HRMS Employee Awards, Kudos points, and Performance Appraisal achievements.

### 6.2 [Workflow & Automation] Weighted Scoring Rubrics, Anonymous Ideation & Auto-Close Deadlines

Replace single aggregate star ratings with structured multi-criteria evaluation scorecards (Impact, Feasibility, Cost, Alignment) for judges, allow optional anonymous employee submissions to eliminate hierarchy bias, and auto-transition Challenges to Finished once End Date passes.

### 6.3 [UX & UI] Duplicate Idea Detection & Employee Upvote Leaderboard

Suggest visually similar existing Creativities as users type a new title to reduce duplicate submissions, and add an engagement leaderboard highlighting top contributors and trending ideas per Challenge.

### 6.4 [Security & Compliance] Intellectual Property Assignment Notice & Evaluator Role Separation

Display a configurable company IP acknowledgment banner on submission forms and restrict Stage transitions/Kanban drag-and-drop strictly to designated Challenge Evaluators rather than allowing any viewer to advance their own idea.
