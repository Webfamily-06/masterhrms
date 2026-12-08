# Marketing Plan — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/marketing-plan-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Marketing Plan – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage marketing plans in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/marketing-plan-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,MarketingPlan |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 968 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | System Setup, Workflow |
| **Detected UI Actions** | View, Edit, Delete, Create, Kanban, Grid View |

---

## 2. End-to-End Functional Flow Explanation

After installing and configuring the prerequisite Planning Add-On (including active Challenges, Stages, and Statuses), marketing managers create a Marketing Plan linked to a non-expired Challenge. They upload a thumbnail and optional video briefing, assign participating team members and roles, attach research files, and populate structured strategy sections (Business Summary, Company Description, Business Initiatives, Target Market, Marketing Channels, and Budget). Teams refine individual sections via the expandable View Marketing Plan Details page, drag plan cards across Kanban stages as campaigns move from draft to approval, and inspect challenge-level campaign alignment in Tree View.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Verify Active Planning Add-On & Non-Expired Challenge"] --> B["Create Marketing Plan with Thumbnail, Video & Team Roles"]
  B --> C["Populate Target Market, Channels, Initiatives & Budget"]
  C --> D["Upload Supporting Market Research & Creative Attachments"]
  D --> E["Review & Inline-Edit Expandable Strategy Sections"]
  E --> F["Drag Plan Across Kanban Stages & Inspect Challenge Tree"]
  F --> G["Print Approved Marketing Strategy Brief"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Marketing Plan Creation & Challenge Gate | Marketing user clicks Create, selects a Challenge, uploads thumbnail/video/attachments, and enters target market, channels, and budget. | Verifies Planning Challenge has not passed its End Date, validates media uploads, and binds System Setup Status/Stage and assigned User Roles. | Plan saves into the List View table (Thumbnail, Creativity Name, Status, Stage, Challenge, Assigned Users) and renders across Grid, Kanban, and Tree views. |
| Expandable Section Inspection & Inline Edit | Reviewer clicks View on a Marketing Plan and expands Business Summary, Attachments, Team, Business Initiative, or Target Market. | Loads sectioned document fields and authorizes targeted partial updates when the user invokes section-specific Edit actions. | Green General header and collapsible accordions render cleanly; inline edits persist immediately without reloading the full intake form. |
| Kanban Stage Progression | Marketing director drags a Marketing Plan card from one stage column to the next in Kanban View. | Updates plan Stage ID against Planning System Setup stages and recalculates per-column totals. | Board column badge counts adjust instantaneously and List/Grid/Tree status indicators synchronize. |
| Challenge-Based Tree Expansion | User toggles Tree View and clicks the expand arrow on a blue Challenge header bar. | Queries all Marketing Plans linked to that Challenge ID and prepares compact visual cards. | Displays plan count on the blue header and expands child plan cards underneath with quick View/Edit/Delete actions. |



### Documented Lifecycle & Status Transitions
- status from the system setup options and choose the appropriate stage from the available system setup stages

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Marketing Plan Add-On is designed to help users build, manage, and execute comprehensive marketing strategies directly within the platform. This Add-On allows users to structure their marketing goals, define their target audiences, allocate resources, track performance, and align their marketing efforts with overall business objectives. With a clean interface and detailed input fields, it ensures that every aspect of a marketing plan from campaign objectives to channel strategies is clearly documented and accessible. This documentation provides a step-by-step guide to help you understand how to access the Marketing Plan Add-On, create new plans, manage existing ones, and make the most out of its features for effective marketing execution.

### How to Install the Add-On?

To Set Up the Marketing Plan Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Planning Add-On, so you need to purchase it first.

### How to Use the Marketing Plan Add-On?


#### Managing the Marketing Plan

- The default list view displays all Marketing Plans in a table format with columns showing Thumbnail Image, Creativity Name, Status, Stage, Challenge, total number of assigned Users, Roles, Rating, total number of Comments, End Time, and Actions. Use the search function to find specific plans quickly.
- In the Actions column, you can click “View” to see all details, “Edit” to modify any information in the plan, or “Delete” to remove the plan permanently.

- **UI Screenshot:** `marketing-plan-dash1.webp` — marketing plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash1.webp))

#### Creating a Marketing Plan

- To create a new Marketing Plan, click the “Create” button at the top of the page. Enter the name of your marketing plan and select a challenge. Note that you can only create a Marketing Plan if the current date is before the challenge end date.
- Upload a thumbnail image to represent your marketing plan visually, then upload a video file if needed for additional context or presentations. Select the status from the system setup options and choose the appropriate stage from the available system setup stages.
- Next, assign users who will be involved in this marketing plan and select their roles. Add a detailed description explaining the purpose and scope of your marketing plan.
- Upload any supporting attachments that might be helpful for the plan. Fill in the business summary section with key business information, then add your company description. Enter details about your team members and their responsibilities in the Team field.
- Define your business initiative and identify your target market in the respective fields. Select your marketing channels from the available options and enter your budget information. Add any additional notes in the Notes section and click “Create” to save your Marketing Plan.

- **UI Screenshot:** `marketing-plan-dash2.webp` — marketing plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash2.webp))

#### View Marketing Plan Details

- When you click the “View” button in the Actions column, you will see a detailed page with expandable sections. The General section is highlighted in green and contains basic information like name, associated challenge, thumbnail image, uploaded video, current status, stage, assigned users, and their roles.
- Click on Business Summary to expand and view the complete business summary of the marketing plan. You can use the “Edit” button below this section to add additional business summary content. The Company Description section shows company information with an “Edit” button for additional company details.
- The Attachments section shows all uploaded supporting files, with an “Edit” button to upload more attachments. Expand Team to review team member information and use the “Edit” button to add more team details.
- The Business Initiative section displays business initiatives and goals with an “Edit” button to add more initiative information. Target Market shows target market analysis with an “Edit” button to include more market data.
- Expand Marketing Channels to view selected marketing channels and strategies with an “Edit” button to include additional channel information. The Budget section displays budget information with an “Edit” button to add more budget details.
- The Notes section contains any additional notes added during creation, with an “Edit” button to include more notes. In the Comment section, you can add new comments related to the marketing plan and attach files to your comments using the “Edit” button.

- **UI Screenshot:** `marketing-plan-dash3.webp` — marketing plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash3.webp))

#### Kanban View

- Click the “Kanban” button to display your Marketing Plans in a board layout with columns representing different stages. Each plan appears as a card showing the thumbnail image, creativity name, status, challenge, and total number of assigned users.
- Each card also includes action buttons for View, Edit, and Delete. You can drag and drop cards between columns to update their stage status easily. This view is perfect for tracking the progress of multiple marketing plans and managing workflow stages visually.

- **UI Screenshot:** `marketing-plan-dash4.webp` — marketing plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash4.webp))

#### Grid View

- Click the Grid View button to see all Marketing Plans displayed in a card-based layout. Each plan appears as an individual card showing the thumbnail image, creativity name, status, stage, challenge, total number of assigned users, roles, rating, total number of comments, total number of attachments, and end time.
- Each card also includes action buttons for View, Edit, and Delete. This view provides a visual overview of all your marketing plans in an organized grid format, making it easy to browse and compare different plans at a glance.

- **UI Screenshot:** `marketing-plan-dash5.webp` — marketing plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash5.webp))

#### Tree View

- To switch to Tree View, click the “Tree View” button at the top of the page. This view presents a hierarchical structure that displays challenges and their associated Marketing Plans in an expandable tree format, showing the parent-child relationships clearly.
- The Tree View includes expand/collapse functionality, indicated by the arrow icon next to each challenge name. Clicking the arrow allows you to expand the challenge to reveal its associated models or collapse it to show only the challenge title, making navigation more organized and focused.
- In the Tree view, each challenge appears as a blue header bar with the number of plans indicated. When expanded, it displays the associated models beneath it in card format, showing key details including the model name, status, stage displayed as stars.

- **UI Screenshot:** `marketing-plan-dash6.webp` — marketing plan ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 6 documentation images and 7 product screenshots, Marketing Plan inherits Planning's clean four-view shell (List, Grid, Kanban, Tree) with a distinctive green-accented General card and collapsible accordions on the View page. However, notice subtle template leakage in the UI copy (columns labeled 'Creativity Name' and Tree View referencing 'models'), highlighting shared boilerplate across the Planning child family.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Managing the Marketing Plan | `marketing-plan-dash1.webp` | marketing plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash1.webp) |
| 2 | Creating a Marketing Plan | `marketing-plan-dash2.webp` | marketing plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash2.webp) |
| 3 | View Marketing Plan Details | `marketing-plan-dash3.webp` | marketing plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash3.webp) |
| 4 | Kanban View | `marketing-plan-dash4.webp` | marketing plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash4.webp) |
| 5 | Grid View | `marketing-plan-dash5.webp` | marketing plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash5.webp) |
| 6 | Tree View | `marketing-plan-dash6.webp` | marketing plan | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/marketing-plan-dash/marketing-plan-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 June 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Marketing Plan Add-on : Marketing Plan Updated
- **v4.3** (June 19th 2024) [Added]: Add-on : Marketing Plan Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Structured Channel Budget Allocator & Visual Media Calendar

Replace free-text Marketing Channels and Budget fields with a structured channel line-item table (Paid Search, Social, Events, Employer Brand) tracking planned spend, target CPA/MQLs, and campaign flight dates on a calendar.

### 6.2 [Architecture & API] Live CRM Lead-Source & Accounting Spend Attribution Sync

Connect Marketing Plan budgets and channels to CRM Lead/Deal UTM tracking and Accounting Expense ledgers so actual spend vs. pipeline ROI updates automatically inside each plan.

### 6.3 [Workflow & Automation] Threaded Stakeholder Comments, Budget Sign-Off & Asset Checklists

Add multi-stage Finance/CMO approval locks before a Marketing Plan moves to the 'Execution' Kanban column, plus automated generation of creative deliverable tasks in Projects/Taskly.

### 6.4 [Master HRMS Integration] Employer Branding & Recruitment Marketing Campaign Alignment

Enable HR Talent Marketing teams in Master HRMS to link Recruitment Career Portal campaigns and candidate source budgets (LinkedIn, campus events, job fairs) to Marketing Plans, measuring cost-per-hire directly alongside candidate source analytics.

### 6.5 [Security & Compliance] Clean UI Terminology, Role-Scoped Budget Visibility & Audit History

Fix copy inconsistencies ('Creativity Name' -> 'Marketing Plan Title'), restrict sensitive campaign budgets/launch plans to assigned roles prior to embargo dates, and log revision timestamps on budget edits.
