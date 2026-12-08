# McKinsey 7-S Model — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/mckinsey-7-s-model-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | McKinsey 7-S Model – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage McKinsey 7-S models in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/mckinsey-7-s-model-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,McKinseyModel |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1283 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | System Setup, Workflow |
| **Detected UI Actions** | List View, Create, View, Edit, Delete, Assign, Kanban |

---

## 2. End-to-End Functional Flow Explanation

After installing Planning and establishing active transformation Challenges, Statuses, and Stages, OD leaders click Create in McKinsey 7-S Model, bind the diagnostic to a non-expired Challenge, upload an org-chart thumbnail or leadership briefing video, assign participating Users and Roles, and populate assessments across all seven 7-S pillars plus supporting attachments. Stakeholders click View to play leadership videos and review General, Description, Attachments, and 7-S alignment findings, drag assessments through maturity stages on the Kanban board, trace alignment against overarching corporate Challenges in Tree View, and print review packs.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Confirm Planning Add-On & Active Transformation Challenge"] --> B["Create 7-S Diagnostic Model with Assigned OD Stakeholders"]
  B --> C["Assess Hard Elements: Strategy, Structure & Systems"]
  C --> D["Assess Soft Elements: Staff, Skills, Style & Shared Values"]
  D --> E["Attach Org Charts, Culture Surveys & Leadership Videos"]
  E --> F["Review Multi-Section Model & Track Stages in Kanban View"]
  F --> G["Inspect Challenge-Based 7-S Tree & Print Alignment Report"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| 7-S Model Creation & Challenge Gate | OD Director submits Create McKinsey 7-S Model selecting a Challenge, Status, Stage, Users, Roles, and 7-S assessment content. | Validates Challenge End Date constraint, saves seven-element fields and org-chart attachments, and links Planning taxonomy references. | Model registers in Managing the McKinsey Model table (Thumbnail, Charter Name, Status, Stage, Challenge, Rating, Actions). |
| Organizational Assessment Inspection | Executive clicks View on a 7-S model record. | Loads General header with video playback controls, scope Description, downloadable org-chart Attachments, and all seven alignment sections. | Presents consolidated view of hard and soft organizational diagnostics for executive review and printing. |
| Kanban Workflow Progression | Transformation lead drags a 7-S card across stage columns (e.g., Baseline Audit -> Realignment Plan). | Persists updated System Setup Stage ID and refreshes card count indicators and assigned-user badges. | Kanban board updates stage totals immediately and propagates stage changes to List, Grid, and Tree views. |
| Challenge-Based 7-S Tree Mapping | HR partner switches to Tree View and expands a transformation Challenge bar. | Queries all McKinsey 7-S models scoped to that Challenge ID. | Expands child 7-S cards showing alignment diagnostics directly mapped beneath the corporate Challenge. |


### Documented Data Table Schemas
- **Columns:** Thumbnail providing visual identification, Charter Name of the model, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating model phase, Challenge fetched dynamically from Challenge Table showing associated business objectives, Rating for performance tracking, and Action column with management options


### Documented Lifecycle & Status Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The McKinsey 7-S Model is a strategic management software that helps organizations analyze and improve their internal alignment using seven key elements: Structure, Strategy, Systems, Staff, Skills, Shared Values, and Style. This Add-On allows users to create comprehensive organizational assessments linked to specific challenges, assign team members and roles, track progress through different stages, and manage multiple models through various viewing options including grid, kanban, and tree structure layouts.

### How To Install The Add-On?

To Set Up the McKinsey Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Planning Add-On, so you need to purchase it first.

### How to use the McKinsey 7-S Model Add-On?


#### Managing the McKinsey Model

- The default List View displays all McKinsey 7-S Models in a comprehensive table format with multiple management options. At the top of the page, you’ll find buttons for Create to add new models, plus three alternative viewing options for different management preferences.
- The main table presents detailed information with columns for Thumbnail providing visual identification, Charter Name of the model, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating model phase, Challenge fetched dynamically from Challenge Table showing associated business objectives, Rating for performance tracking, and Action column with management options.
- In the Action column, you have powerful options available: View to access complete model details and all strategic information, Edit to modify any aspect of the model including organizational assessments and team assignments, and Delete to remove models that are no longer relevant to your business strategy.

- **UI Screenshot:** `mckinsey-7-s-model-dash1.webp` — mckinsey 7s model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash1.webp))

#### Creating the McKinsey 7-S Model

- To create a new McKinsey 7-S Model, click the “Create” button at the top of the page. Start by entering the Name for your strategic analysis model, which should clearly identify the scope or focus of your organizational assessment.
- Select the Challenge from the dropdown menu, which fetches data from the Challenges. Important note: if the current date is greater than the Challenge End Date, you will not be able to create a McKinsey 7-S Model, ensuring all models remain aligned with active or future business challenges.
- Upload a Thumbnail Image to provide visual identification for your model, and Upload Video content if you have supporting presentations or explanatory materials. Choose the appropriate Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetched from System Setup to indicate the current phase of your analysis.
- Assign the Users involved in this strategic analysis by selecting users, and choose the appropriate Role from the Role dropdown to define team member responsibilities. Add a comprehensive Description that outlines the purpose and scope of your organizational assessment.
- Continue with the seven strategic elements by entering detailed information for Structure, explaining how your organization is organized and the formal relationships between different departments and levels. Document your Strategy by identifying your plan to achieve competitive advantage and business objectives.
- Add comprehensive details for the system, outlining the processes, procedures, and information systems that support your organization’s operations. Complete the staff assessment by documenting Staff, identifying the people in your organization and their capabilities.
- Enter information for Skills, explaining the capabilities and competencies your organization possesses. Document Shared Values by identifying the core beliefs, culture, and guiding principles that drive your organization’s behavior and decision-making.
- Include relevant Notes for additional observations, methodology details, or strategic insights, and attach supporting files through the Attachments field for research data, organizational charts, or reference materials. Once all fields are completed, click “Create” to create your McKinsey 7-S Model.

- **UI Screenshot:** `mckinsey-7-s-model-dash2.webp` — mckinsey 7s model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash2.webp))

#### Viewing the Model

- To view a McKinsey 7-S Model, click the “View” button in the Action column of any model in the list. This opens the McKinsey 7-S Model Details page with a comprehensive view of all information organized in sections for easy navigation.
- The view page is structured with multiple sections starting with the General section which displays the model name, associated challenge, thumbnail image, uploaded video with playback controls, current status fetched from System Setup, stage information, assigned users from the Users Table, their designated roles from the Roles Table, and star rating system.
- The Description section shows the complete purpose and scope of the organizational assessment as entered during creation. This section provides detailed context about the model objectives and methodology. An “Edit” button is available below this section to add new description content.
- The Attachments section provides access to all supporting files including research data, organizational charts, reference materials, or any other documents uploaded during the model creation process. You can download or view these attachments directly from this section. Use the “Edit” button below to upload additional attachments.
- The Structure section displays all information about how your organization is organized and the formal relationships documented during the assessment. This section shows the complete organizational structure details identified during the strategic analysis process. Click the “Edit” button below to include additional structural information.
- The Strategy section shows your organization’s plan to achieve competitive advantage and business objectives.The System section displays the processes, procedures, and information systems that support your organization’s operations. The “Edit” button allows you to document additional strategic elements as they are developed.
- The Staff section shows information about the people in your organization and their capabilities. Review all staff-related documentation and human resource assessments. The “Edit” button enables you to document additional staff information as organizational changes occur.
- The Skill section displays the capabilities and competencies your organization possesses. This section provides detailed information about organizational skills and competencies identified during the assessment. Click the “Edit” button to include additional skill documentation.
- The Shared Values section contains the core beliefs, culture, and guiding principles that drive your organization’s behavior and decision-making. This section shows all values documentation from the analysis. Use the “Edit” button to add new shared values as organizational culture evolves.
- The Notes section contains additional observations, methodology details, strategic insights, or any supplementary information added during the model creation. This section provides context and additional commentary on the McKinsey 7-S analysis. Click the “Edit” button to include additional notes and observations.
- At the bottom is the Comment section where you can post comments easily. You can also attach files in the comments section if needed.

- **UI Screenshot:** `mckinsey-7-s-model-dash3.webp` — mckinsey 7s model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash3.webp))

#### Kanban View

- The Kanban View organizes McKinsey 7-S Models into columns based on their current stage, providing a workflow-based visualization with drag and drop functionality. You can easily move models between different stages by dragging cards from one column to another.
- Each Kanban card shows essential information including the total number of assigned users working on the model.
- The drag and drop functionality allows you to update the stage of any McKinsey 7-S Model by simply moving it to the appropriate column. Action buttons on each card include View for detailed information, Edit for modifications, and Delete for removal. This view is ideal for tracking the progress of multiple models through different stages of completion.

- **UI Screenshot:** `mckinsey-7-s-model-dash4.webp` — mckinsey 7s model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash4.webp))

#### Tree View

- To switch to Tree View, click the “Tree View” button at the top of the page. This view presents a hierarchical structure that displays challenges and their associated McKinsey 7-S Models in an expandable tree format, showing the parent-child relationships clearly.
- The Tree View includes expand/collapse functionality, indicated by the arrow icon next to each challenge name. Clicking the arrow allows you to expand the challenge to reveal its associated models or collapse it to show only the challenge title, making navigation more organized and focused.
- In the Tree view, each challenge appears as a blue header bar with the number of plans indicated. When expanded, it displays the associated models beneath it in card format, showing key details including the model name, status, stage, and rating displayed as stars.

- **UI Screenshot:** `mckinsey-7-s-model-dash5.webp` — mckinsey 7s model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 documentation images and 7 product screenshots, McKinsey 7-S Model reproduces the standard Planning child interface (List, Grid with countdown timers, Kanban, Tree, and sectioned Detail View with video playback). While operationally uniform, representing the iconic interconnected 7-S web solely as stacked text sections misses the visual clarity of spotting hard-vs-soft element conflicts at a glance.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Managing the McKinsey Model | `mckinsey-7-s-model-dash1.webp` | mckinsey 7s model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash1.webp) |
| 2 | Creating the McKinsey 7-S Model | `mckinsey-7-s-model-dash2.webp` | mckinsey 7s model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash2.webp) |
| 3 | Viewing the Model | `mckinsey-7-s-model-dash3.webp` | mckinsey 7s model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash3.webp) |
| 4 | Kanban View | `mckinsey-7-s-model-dash4.webp` | mckinsey 7s model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash4.webp) |
| 5 | Tree View | `mckinsey-7-s-model-dash5.webp` | mckinsey 7s model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mckinsey-7-s-model-dash/mckinsey-7-s-model-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 13 June 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.3** (June 19th 2024) [Added]: Add-on : McKinsey 7-S Model Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Auto-Populate Structure, Staff & Skills Directly From Live Master HRMS Data

Turn McKinsey 7-S into a living HR Organizational Design powerhouse in Master HRMS by auto-hydrating 'Structure' from live Org Charts/span-of-control metrics, 'Staff' from headcount/demographics/turnover analytics, and 'Skills' from Employee Competency Matrices & Training completion rates.

### 6.2 [UX & UI] Interactive 7-S Alignment Network Diagram & As-Is vs. To-Be Gap Matrix

Add an interactive heptagonal 7-S network graph with Shared Values at the center, color-coding connecting edges (green aligned, amber strained, red misaligned) based on 1-5 pairwise consistency scores alongside side-by-side Current vs. Target state columns.

### 6.3 [Workflow & Automation] Employee Pulse Survey Integration for 'Style' & 'Shared Values' Evidence

Feed anonymized culture pulse survey scores and manager 360-feedback trends into the 'Style' and 'Shared Values' nodes automatically so executives assess cultural alignment using employee data rather than purely top-down assumptions.

### 6.4 [Security & Compliance] Restructuring Confidentiality ACLs & Board-Level Audit History

Because 7-S reviews frequently accompany reorganizations or mergers, enforce strict workspace-independent ACL encryption so sensitive Structure/Staff scenarios remain invisible to standard HR admins until explicitly published.

### 6.5 [Architecture & API] Link Misalignment Findings Directly to Change-Management Projects & Requisitions

Allow clicking any red-flagged 7-S element (e.g., Skills gap or Systems bottleneck) to spawn linked Training programs, Recruitment headcount requisitions, or IT transformation Charters with bidirectional status sync.
