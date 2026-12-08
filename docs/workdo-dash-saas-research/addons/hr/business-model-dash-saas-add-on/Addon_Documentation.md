# Business Model — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/business-model-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Business Model – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage business models in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/business-model-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,BusinessModel |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1423 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | System Setup, Workflow, Assets |
| **Detected UI Actions** | List View, Create, View, Edit, Delete, Assign, Kanban |

---

## 2. End-to-End Functional Flow Explanation

With the Planning Add-On installed and active Challenges/Stages/Statuses configured, strategists click Create in Business Model to link a new canvas to a non-expired Challenge. They upload a thumbnail and optional explainer video, pick System Setup Status and Stage, assign team members and roles, and fill out the Business Model Canvas dimensions alongside research attachments. Stakeholders open View Business Model to play embedded videos and review structured sections, monitor live challenge countdown timers in Grid View, drag models across maturation stages in Kanban View, and inspect parent Challenge groupings via expandable blue headers in Tree View.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Verify Planning Add-On & Active Challenge Deadline"] --> B["Create Business Model with Video, Thumbnail & Role Assignments"]
  B --> C["Capture Value Propositions, Customer Segments, Partners & Economics"]
  C --> D["Attach Market Research & Validation Evidence Files"]
  D --> E["Monitor Live Challenge Countdown & Comments in Grid View"]
  E --> F["Drag Canvas Across Validation Stages in Kanban View"]
  F --> G["Inspect Challenge Hierarchy in Tree View & Print Canvas"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Business Model Creation & Deadline Check | Strategist clicks Create, chooses a Challenge, assigns Users/Roles, uploads media, and submits Business Model Canvas inputs. | Validates that current date has not passed the Challenge End Date, persists canvas attributes, and binds Planning Status/Stage references. | New model populates Managing Business Models table (Thumbnail, Charter Name, Status, Stage, Challenge, Rating, Actions) and appears in Grid/Kanban/Tree views. |
| Detail Inspection & Video Playback | Team member clicks View on a Business Model row or card. | Fetches General metadata, Description, Attachments, canvas blocks, and video stream source. | Displays full Business Model Details view with native video playback controls, downloadable research attachments, and canvas narrative sections. |
| Grid View Countdown & Engagement Rollup | Product lead switches to Grid View to review active business models. | Calculates remaining time against each linked Challenge's End Date and aggregates total comments, attachments, and assigned users. | Cards render live countdown timers alongside engagement counters for quick bottleneck triage. |
| Kanban Stage Transition | Business architect drags a Business Model card from Ideation to Validated stage column. | Commits updated System Setup Stage ID to the database and recalculates column totals. | Kanban column counter updates immediately and List/Tree views mirror the new stage. |


### Documented Data Table Schemas
- **Columns:** Thumbnail providing visual identification, Charter Name of the business model, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating model phase, Challenge fetched dynamically from Challenges showing associated business objectives, Rating for performance tracking, and Action column with management options


### Documented Lifecycle & Status Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Business Model Add-On is a strategic business design tool that helps organizations create and visualize their business models using the Business Model Canvas framework. This Add-On allows users to develop comprehensive business models covering nine essential building blocks including Key Partners, Key Activities, Value Propositions, Customer Relationships, Channels, Customer Segments, Cost Structure, Revenue Streams, and Key Resources. Users can link models to specific challenges, assign team members and roles, track progress through different stages, and manage multiple business models through various viewing options including grid, kanban, and tree structure layouts.

### How To Install The Add-On?

To Set Up the Business Model Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Planning Add-On, so you need to purchase it first.

### How to Use the Business Model Add-On?


#### Managing Business Models

- The default List View displays all Business Models in a comprehensive table format with multiple management options. At the top of the page, you’ll find buttons for Create to add new models, plus three alternative viewing options for different management preferences.
- The main table presents detailed information with columns for Thumbnail providing visual identification, Charter Name of the business model, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating model phase, Challenge fetched dynamically from Challenges showing associated business objectives, Rating for performance tracking, and Action column with management options.
- In the Action column, you have powerful options available: View to access complete model details and all business information, Edit to modify any aspect of the model including business canvas elements and team assignments, and Delete to remove models that are no longer relevant to your business strategy.

- **UI Screenshot:** `business-model-dash1.webp` — business model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash1.webp))

#### Creating a Business Model

- To create a new Business Model, click the “Create” button at the top of the page. Start by entering the Name for your business model, which should clearly identify the scope or focus of your business design.
- Select the Challenge from the dropdown menu, which fetches data from the Challenge. Important note: if the current date is greater than the Challenge End Date, you will not be able to create a Business Model, ensuring all models remain aligned with active or future business challenges.
- Upload a Thumbnail Image to provide visual identification for your business model, and Upload Video content if you have supporting presentations or explanatory materials. Choose the appropriate Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetched from System Setup to indicate the current phase of your model development.
- Assign the Users involved in this business modeling by selecting from the Users dropdown, and choose the appropriate Role from the Roles dropdown to define team member responsibilities. Add a comprehensive Description that outlines the purpose and scope of your business model.
- Continue with the business model canvas components by entering detailed information for Key Partners, identifying the network of suppliers and partners that make the business model work. Document your Key Activities by specifying the most important things your company must do to make the business model work.
- Add comprehensive details for Value Propositions, outlining the bundle of products and services that create value for a specific customer segment. Complete the customer relationship assessment by documenting Customer Relationships, identifying the types of relationships your company establishes with specific customer segments.
- Enter information for Channels, explaining how your company communicates with and reaches its customer segments to deliver value propositions. Document Customer Segments by identifying the different groups of people or organizations your enterprise aims to reach and serve.
- Add detailed Cost Structure information including the most important costs incurred while operating under your business model. Include the Revenue Stream section specifying the cash your company generates from each customer segment.
- Complete the Key Resources section with the most important assets required to make your business model work. Include relevant Notes for additional observations, methodology details, or business insights, and attach supporting files through the Attachments field for market research data, business documents, or reference materials. Once all fields are completed, click “Create” to create your Business Model.

- **UI Screenshot:** `business-model-dash2.webp` — business model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash2.webp))

#### View Business Model

- To view a Business Model, click the “View” button in the Action column of any model in the list. This opens the Business Model Details page with a comprehensive view of all information organized in sections for easy navigation.
- The view page is structured with multiple sections starting with the General section which displays the model name, associated challenge, thumbnail image, uploaded video with playback controls, current status fetched from System Setup, stage information, assigned users from the Users Table, their designated roles from the Roles Table, and star rating system.
- The Description section shows the complete purpose and scope of the business model as entered during creation. This section provides detailed context about the model objectives and methodology. An “Edit” button is available below this section to add new description content.
- The Attachments section provides access to all supporting files including market research data, business documents, reference materials, or any other documents uploaded during the model creation process. You can download or view these attachments directly from this section.
- The Key Partners section displays the network of suppliers and partners that make the business model work as documented during the modeling process. This section shows the complete key partners details identified during the business analysis process. Click the “Edit” button below to include additional key partner information.
- The Key Activities section shows the most important things your company must do to make the business model work. Review the comprehensive key activities documentation identified in the model. The “Edit” button allows you to document additional key activities as they are developed.
- The Value Propositions section displays the bundle of products and services that create value for specific customer segments documented during the business modeling process. This section outlines all the value propositions documented during the strategic planning process. Use the “Edit” button to include new value proposition information as business offerings evolve.
- The Customer Relationships section shows information about the types of relationships your company establishes with specific customer segments. The Channels section displays how your company communicates with and reaches its customer segments to deliver value propositions. The “Edit” button enables you to document additional customer relationship information as business interactions change.
- The Customer Segments section contains the different groups of people or organizations your enterprise aims to reach and serve. The Cost Structure section displays the most important costs incurred while operating under your business model. Use the “Edit” button to add new customer segments as target markets evolve.
- The Revenue Stream section shows the cash your company generates from each customer segment. The Key Resources section contains the most important assets required to make your business model work. Click the “Edit” button to include additional revenue stream documentation.
- The Notes section contains additional observations, methodology details, business insights, or any supplementary information added during the model creation.Click the “Edit” button to include additional notes and observations.
- At the bottom is the Comment section where you can post comments easily. You can also attach files in the comments section if needed.

- **UI Screenshot:** `business-model-dash3.webp` — business model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash3.webp))

#### Kanban View

- The Kanban View organizes Business Models into columns based on their current stage, providing a workflow-based visualization with drag and drop functionality. You can easily move models between different stages by dragging cards from one column to another.
- Each Kanban card shows essential information including the total number of assigned users.
- The drag and drop functionality allows you to update the stage of any Business Model by simply moving it to the appropriate column. View for detailed information, Edit for modifications, and Delete for removal. This view is ideal for tracking the progress of multiple models through different stages of completion.

- **UI Screenshot:** `business-model-dash4.webp` — business model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash4.webp))

#### Tree View

- To switch to Tree View, click the “Tree View” button at the top of the page. This view presents a hierarchical structure that displays challenges and their associated Business Model in an expandable tree format, showing the parent-child relationships clearly.
- The Tree View includes expand/collapse functionality, indicated by the arrow icon next to each challenge name. Clicking the arrow allows you to expand the challenge to reveal its associated models or collapse it to show only the challenge title, making navigation more organized and focused.
- In the Tree view, each challenge appears as a blue header bar with the number of plans indicated. When expanded, it displays the associated models beneath it in card format, showing key details including the model name, status, stage, and rating displayed as stars.

- **UI Screenshot:** `business-model-dash5.webp` — business model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Across 5 documentation screenshots and 7 product images, Business Model follows Planning's standard CRUD-and-detail layout (List, Grid with live countdown timers, Kanban, Tree, and sectioned Detail View) rather than rendering a true visual 9-block Osterwalder wall-canvas. Additionally, notice its last update (Feb 2026) predates the late-2026 RTL/UI refresh wave seen in Recruitment and Planning, and table headers retain generic 'Charter Name' text.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Managing Business Models | `business-model-dash1.webp` | business model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash1.webp) |
| 2 | Creating a Business Model | `business-model-dash2.webp` | business model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash2.webp) |
| 3 | View Business Model | `business-model-dash3.webp` | business model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash3.webp) |
| 4 | Kanban View | `business-model-dash4.webp` | business model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash4.webp) |
| 5 | Tree View | `business-model-dash5.webp` | business model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-model-dash/business-model-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 14 June 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.3** (June 19th 2024) [Added]: Add-on : Business Model Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] True Interactive 9-Block Visual Canvas Board with Sticky Notes

Replace linear form accordions on the View/Edit screen with an authentic 9-block Business Model Canvas spatial grid (Key Partners, Activities, Resources, Value Propositions, Relationships, Channels, Segments, Cost Structure, Revenue Streams) supporting color-coded sticky notes and drag-and-drop grouping.

### 6.2 [Workflow & Automation] Hypothesis Validation Experiments & Pivot Version Snapshots

Allow teams to tag individual canvas blocks as 'Assumed', 'Testing', or 'Validated' with linked customer-discovery evidence, and snapshot Business Model v1 -> v2 pivots with side-by-side diff highlighting.

### 6.3 [Architecture & API] Live Unit-Economics Calculator Linked to ERP Revenue & Cost Centers

Wire the Revenue Streams and Cost Structure blocks to live Accounting, CRM, and Payroll cost-center figures to model CAC, LTV, gross margin, and break-even headcount directly on the canvas.

### 6.4 [Master HRMS Integration] Map Key Activities & Key Resources to Workforce Capabilities

Link the canvas's 'Key Resources' and 'Key Activities' blocks directly to Master HRMS Departments, Job Roles, and Core Competencies so leadership immediately sees hiring or upskilling gaps required to execute a new business model.

### 6.5 [Security & Compliance] IP Confidentiality Watermarks & Export Access Controls

Enforce strict role-based read/export permissions on pre-launch business models and stamp printed/PDF canvases with viewer identity and timestamp watermarks to protect proprietary commercial strategy.
