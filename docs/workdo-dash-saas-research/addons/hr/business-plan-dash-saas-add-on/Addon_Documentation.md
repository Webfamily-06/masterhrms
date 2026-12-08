# Business Plan — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/business-plan-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Business Plan – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage business plans in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/business-plan-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,BusinessPlan |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 1343 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Projects, Sales, System Setup, Workflow |
| **Detected UI Actions** | List View, Create, View, Edit, Delete, Assign, Grid View, Kanban |

---

## 2. End-to-End Functional Flow Explanation

Prerequisites require installing the Planning Add-On and configuring active Challenges, Stages, and Statuses. Executives click Create in Business Plan, enter the plan Charter Name, pick a valid active Challenge, upload thumbnail and presentation videos, select Status/Stage, assign collaborating Users and Roles, and populate strategic and financial narrative blocks alongside supporting financial attachments. Reviewers open the View Business Plan screen to watch embedded pitch videos, inspect General/Description/Attachments/Financial sections, advance plan maturity via Kanban drag-and-drop, and print formalized copies for investor or board meetings.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Ensure Active Planning Challenge & System Setup Stages"] --> B["Create Business Plan Linked to Non-Expired Challenge"]
  B --> C["Upload Pitch Video, Thumbnail & Financial Research Files"]
  C --> D["Author Executive Summary, Market Analysis, Budget & Projections"]
  D --> E["Assign Executive Authors & Collaborator Roles"]
  E --> F["Review Multi-Section Detail Page & Advance via Kanban"]
  F --> G["Generate Print-Ready Investor & Board Document"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Business Plan Authoring & Validation | Author submits the Create Business Plan form with Charter Name, Challenge, Budget, Status, Stage, Users, Roles, and media uploads. | Validates Challenge End Date constraint, stores video/thumbnail/document blobs, and binds user/role assignments from core user tables. | Plan is added to Managing Business Plan table with Thumbnail, Creativity Name, Status, Stage, Challenge, and Budget columns. |
| Rich Detail & Video Playback View | Stakeholder clicks View on a Business Plan entry. | Fetches structured plan metadata, narrative blocks, attachment manifests, and streams uploaded presentation video. | Renders Business Plan Details page featuring General summary with native video playback controls, full Description, and downloadable Attachments. |
| Stage Update via Kanban Drag-and-Drop | Executive moves a Business Plan card from Draft to Investor Review column on the Kanban board. | Persists updated System Setup Stage assignment and recalculates stage card counts and assigned-user tallies. | Kanban board reflects new stage position immediately and updates status across List, Grid, and Tree views. |
| Challenge Tree Exploration | User activates Tree View to review strategic alignment across initiatives. | Groups Business Plan records beneath parent Planning Challenge nodes. | Displays hierarchical Challenge-to-Business-Plan tree with quick View/Edit/Delete actions per plan. |


### Documented Data Table Schemas
- **Columns:** Thumbnail Image providing visual identification, Creativity Name of the business plan, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating plan phase, Challenge fetched dynamically from Challenge Table showing associated business objectives, and the Budget


### Documented Lifecycle & Status Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Business Plan Add-On is a comprehensive business planning tool that helps organizations and entrepreneurs create detailed business plans for strategic planning and funding purposes. This Add-On allows users to develop complete business plans linked to specific challenges, assign team members and roles, track progress through different stages, and manage multiple business plans through various viewing options, including grid, kanban, and tree structure layouts.

### How to Install the Add-On?

To Set Up the Business Plan Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note:This Add-On is dependent on the Planning Add-On, so you need to purchase it first.

### How to Use the Business Plan Add-On?


#### Managing Business Plan

- The default List View displays all Business Plans in a clear and comprehensive table format, providing multiple management options. At the top of the page, you will find the Create button to add new business plans, along with three alternative viewing options to suit different management preferences.
- The main table presents detailed information with columns for Thumbnail Image providing visual identification, Creativity Name of the business plan, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating plan phase, Challenge fetched dynamically from Challenge Table showing associated business objectives, and the Budget. and an Action column with management options.
- In the Action column, you have options available: View to access complete plan details and all business information, Edit to modify any aspect of the plan including business assessments and team assignments, and Delete to remove plans that are no longer relevant to your business strategy.

- **UI Screenshot:** `business-plan-dash1.webp` — business plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash1.webp))

#### Creating a business plan

- To create a new Business Plan, click the “Create” button at the top of the page. Start by entering the Charter Name for your business plan, which should clearly identify the scope or focus of your business venture.
- Select the Challenge from the dropdown menu, which fetches data from the Challenge Table. Important note: if the current date is greater than the Challenge End Date, you will not be able to create a Business Plan, ensuring all plans remain aligned with active or future business challenges.
- Upload a Thumbnail Image to provide visual identification for your business plan, and Upload Video content if you have supporting presentations or explanatory materials. Choose the appropriate Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetched from System Setup to indicate the current phase of your planning process.
- Assign the Users involved in this business planning by selecting from the Users Table, and choose the appropriate Role from the Roles Table dropdown to define team member responsibilities. Add a comprehensive Description that outlines the purpose and scope of your business plan.
- business insights, and attach supporting files through the Attachments field for market research data, financial documents, or reference materials.
- Continue with the business plan components by entering detailed information for Executive Summary, providing a concise overview of your business concept, financial features, and requirements. Document your Company Description by identifying your business structure, ownership, location, and legal form of organization.
- Add comprehensive details for Market Analysis, outlining your target market, market size, competitive analysis, and market trends. Complete the organizational assessment by documenting Organization & Management, identifying key personnel, organizational structure, and management team qualifications.
- Enter information for Service and Products Analysis, explaining your products or services, competitive advantages, and development stage. Document Marketing and Sales by identifying your marketing strategy, sales strategy, pricing, and distribution channels.
- Add detailed Budget information including startup costs, operating expenses, and revenue projections. Include Investment / Funding Request section specifying funding requirements, potential return on investment, and use of funds.
- Complete the Financial Projects section with detailed financial forecasts, cash flow projections, and break-even analysis. Include relevant Notes for additional observations, methodology details.
- Once all fields are completed, click “Create” to create your Business Plan.

- **UI Screenshot:** `business-plan-dash2.webp` — business plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash2.webp))

#### View Business Plan

- To view a Business Plan, click the “View” button in the Action column of any plan in the list. This opens the Business Plan Details page with a comprehensive view of all information organized in sections for easy navigation.
- The view page is structured with multiple sections starting with the General section which displays the plan name,, uploaded video with playback controls, current status fetched from System Setup, stage information and Budget.
- The Description section shows the complete purpose and scope of the business plan as entered during creation. This section provides detailed context about the plan objectives and methodology. An “Edit” button is available below this section to edit description content.
- The Attachments section provides access to all supporting files including market research data, financial documents, reference materials, or any other documents uploaded during the plan creation process. You can download or view these attachments directly from this section.
- The Executive Summary section displays the concise overview of your business concept, financial features, and requirements documented during the planning process. This section shows the complete executive summary details identified during the business analysis process. Click the “Edit” button below to include additional executive summary information.
- The Company Description section shows your business structure, ownership, location, and legal form of organization. The Market Analysis section displays the target market information, market size, competitive analysis, and market trends documented during the business planning process. The “Edit” button allows you to document additional company elements as they are developed.
- The Marketing and Sales section contains the marketing strategy, sales strategy, pricing, and distribution channels that drive your business approach. The Budget section displays detailed startup costs, operating expenses, and revenue projections. Use the “Edit” button to add new marketing and sales strategies as business approaches evolve.
- The Organization & Management section shows information about key personnel, organizational structure, and management team qualifications. The Service and Products Analysis section displays your products or services, competitive advantages, and development stage information. The “Edit” button enables you to document additional organizational information as business structure changes occur.
- The Investment / Funding Request section shows funding requirements, potential return on investment, and use of funds information.The Financial Projects section contains detailed financial forecasts, cash flow projections, and break-even analysis documentation. Click the “Edit” button to include additional funding documentation.
- The Notes section contains additional observations, methodology details, business insights, or any supplementary information added during the plan creation. This section provides context and additional commentary on the business plan. Click the “Edit ” button to include additional notes and observations.

- **UI Screenshot:** `business-plan-dash3.webp` — business plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash3.webp))

#### Grid View

- The GridView displays Business Plans in a visual card-based layout, making it easier to browse through multiple plans at once. Each plan appears as a card showing the thumbnail image, name, and key information for quick identification. Each grid card displays the current status,stage, challenge, and budget.
- Action options are available on each card including View to see complete details, Edit to modify the plan, and Delete to remove the plan. This grid format is particularly useful when you need to compare multiple business plans visually or when managing a large number of strategic planning models.

- **UI Screenshot:** `business-plan-dash4.webp` — business plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash4.webp))

#### Kanban View

- The Kanban View organizes Business Plans into columns based on their current stage, providing a workflow-based visualization with drag and drop functionality. You can easily move plans between different stages by dragging cards from one column to another.
- Each Kanban card shows essential information including the total number of assigned users working on the plan.
- The drag and drop functionality allows you to update the stage of any Business Plan by simply moving it to the appropriate column. Action buttons on each card include View for detailed information, Edit for modifications, and Delete for removal. This view is ideal for tracking the progress of multiple plans through different stages of completion.

- **UI Screenshot:** `business-plan-dash5.webp` — business plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash5.webp))

#### Tree View

- The Tree View organizes Business Plans in a hierarchical structure based on their associated challenges. This creates a tree-like display where challenges serve as parent nodes and their related business plans appear as child nodes underneath.
- This organizational structure helps you understand the relationship between different challenges and their corresponding business plans, making it easier to manage complex projects with multiple interconnected business objectives.

- **UI Screenshot:** `business-plan-dash6.webp` — business plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 documentation images and 6 product screenshots, Business Plan mirrors the Planning UI family (List/Grid/Kanban/Tree plus sectioned Detail View with embedded video player) while surfacing a dedicated Budget column in List View. Like Marketing Plan, lingering boilerplate labels ('Charter Name', 'Creativity Name') indicate shared code scaffolding that should be polished for executive investor audiences.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Managing Business Plan | `business-plan-dash1.webp` | business plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash1.webp) |
| 2 | Creating a business plan | `business-plan-dash2.webp` | business plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash2.webp) |
| 3 | View Business Plan | `business-plan-dash3.webp` | business plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash3.webp) |
| 4 | Grid View | `business-plan-dash4.webp` | business plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash4.webp) |
| 5 | Kanban View | `business-plan-dash5.webp` | business plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash5.webp) |
| 6 | Tree View | `business-plan-dash6.webp` | business plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-plan-dash/business-plan-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 June 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Business Plan Add-on : Business Plan Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Bussines Plan Add-on : Bussines Plan Updated
- **v4.3** (June 19th 2024) [Added]: Add-on : Business Plan Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Interactive 3-to-5 Year Financial Projection Tables & Live Accounting Actuals

Replace static prose financial projections with an embedded spreadsheet-style P&L, Cash Flow, and Headcount Cost modeling engine that pulls historical baseline actuals directly from Accounting and Payroll.

### 6.2 [UX & UI] Branded PDF/DOCX Investor Pitch Book & Scenario Comparison

Upgrade basic browser printing to an automated branded PDF Executive Deck generator with table of contents, cover page, financial charts, and Base/Best/Worst-case scenario tabs.

### 6.3 [Security & Compliance] Watermarked External Investor Data Room Links with Expiry

Allow founders to share read-only, passcode-protected, viewer-watermarked Business Plan links with prospective investors or lenders with view analytics and expiration dates rather than exporting static unprotected PDFs.

### 6.4 [Workflow & Automation] Section-Level Sign-Offs & Milestone Tracking Against Plan Assumptions

Assign individual sections (Market Analysis -> CMO, Financial Projections -> CFO, Hiring Plan -> CHRO) with completion percentages and automated quarterly variance check-ins comparing actual ERP performance to plan forecasts.

### 6.5 [Master HRMS Integration] Workforce Headcount & Compensation Forecast Linking

Tie the Business Plan's staffing growth roadmap directly into Master HRMS Headcount Planning and Recruitment Requisitions so planned hires automatically compute fully loaded salary/benefits projections and open approved roles by quarter.
