# Porter’s Five Forces Model — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/porters-five-model-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Porter’s Five Forces – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage Porter’s Five Forces analysis in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/porters-five-model-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,PortersFiveForcesModel |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1199 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | System Setup |
| **Detected UI Actions** | List View, Create, View, Edit, Delete, Assign, Kanban |

---

## 2. End-to-End Functional Flow Explanation

With the prerequisite Planning Add-On active and Challenges/Stages/Statuses configured, competitive intelligence analysts click Create in Porter’s Five Forces Model, bind the model to a non-expired Planning Challenge, assign collaborating Users and Roles, upload thumbnails, competitor research attachments, and explainer videos, and document all five competitive forces plus organizational effects and goal descriptions. Executives click View to inspect General Details, Description, Attachments, and Goal Description—updating individual sections via inline Edit buttons—while advancing reviews across stage columns in Kanban View (with three-dot quick action menus) and reviewing challenge-level alignment in Tree View.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Verify Planning Add-On & Active Industry Strategy Challenge"] --> B["Create Five Forces Model & Assign Analysts/Roles"]
  B --> C["Evaluate Supplier Power, Buyer Power & Threat of Substitutes"]
  C --> D["Evaluate Threat of New Entrants, Rivalry & Org Effects"]
  D --> E["Attach Competitor Research, Pricing Data & Explainer Video"]
  E --> F["Inline-Edit Goals/Attachments & Advance Stages via Kanban"]
  F --> G["Inspect Challenge Tree & Print Competitive Positioning Pack"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Competitive Model Creation & Challenge Gate | Analyst submits Create Porter’s Five Forces Model with selected Planning Challenge, Users/Roles, force narratives, and attachments. | Validates Challenge End Date boundary, stores five-force inputs and competitor files, and binds Planning Status and Stage references. | Model registers in Manage Porter’s Five Forces Model table (Thumbnail, Name, Status, Stage, Challenge, Rating, Actions). |
| Sectioned Detail Inspection & Inline Edits | Executive clicks View and uses inline Edit buttons on Attachments or Goal Description sections. | Loads General Details, Description, Attachments, and Goal Description; saves incremental section updates without full-form resubmission. | Updated goal statements and newly uploaded competitor research files display immediately inside the detail view. |
| Kanban Drag-and-Drop & Three-Dot Card Actions | Strategy manager drags a Five Forces card across stage columns or opens the card's three-dot menu. | Persists updated stage/status mapping and reveals contextual View/Edit/Delete operations per card. | Card relocates with updated stage badge, rating, and column counters synced across List, Grid, and Tree views. |
| Challenge-Based Tree Expansion | User toggles Tree View and expands a blue Challenge header bar. | Fetches all Five Forces models mapped to the selected Planning Challenge ID. | Expands child model cards beneath the Challenge header showing count badge and direct action triggers. |


### Documented Data Table Schemas
- **Columns:** Thumbnail Image providing visual identification, Name of the analysis model, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating analysis phase, Challenge fetched dynamically from Challenge Table showing associated business objectives, Rating for performance tracking, and Action column with management options


### Documented Lifecycle & Status Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Porter’s Five Forces Model is a strategic analysis software designed to help businesses evaluate competitive forces within their industry. This system allows organizations to create comprehensive analyses using Porter’s framework, which examines five key competitive forces: threat of new entrants, bargaining power of suppliers, bargaining power of buyers, threat of substitute products, and competitive rivalry. The software enables teams to collaborate on strategic assessments, track progress through different stages, and generate detailed reports for informed decision-making.

### How to Install the Add-On?

To Set Up the Porter’s Five Forces Model Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Planning Add-On, so you need to purchase it first.

### How To Use the Porter’s Five Forces Model Add-On?


#### Manage Porter’s Five Forces Model

- The default List View displays all Porter’s Five Forces Models in a comprehensive table format with multiple management options. At the top of the page, you’ll find buttons for Create Porter’s Five Forces Model to add new analyses, plus three alternative viewing options for different management preferences.
- The main table presents detailed information with columns for Thumbnail Image providing visual identification, Name of the analysis model, Status fetched from System Setup showing current progress, Stage fetched from System Setup indicating analysis phase, Challenge fetched dynamically from Challenge Table showing associated business objectives, Rating for performance tracking, and Action column with management options.
- In the Action column, you have powerful options available: View to access complete analysis details and all strategic information, Edit to modify any aspect of the model including strategic assessments and team assignments, and Delete to remove analyses that are no longer relevant to your business strategy.

- **UI Screenshot:** `porters-five-forces-model-dash1.webp` — porters-five-forces-model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash1.webp))

#### Creating Porter’s Five Forces Model

- To create a new Porter’s Five Forces Model, click the “Create” button at the top of the page. Start by entering the Name for your strategic analysis model, which should clearly identify the scope or focus of your competitive analysis.
- Select the Challenge from the dropdown menu, which fetches data from the Planning Challenge. Important note: if the current date is greater than the Challenge End Date, you will not be able to create a Porter’s Five Forces Model, ensuring all analyses remain aligned with active or future business challenges.
- Upload a Thumbnail Image to provide visual identification for your analysis model, and Upload Video content if you have supporting presentations or explanatory materials. Choose the appropriate Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetched from System Setup to indicate the current phase of your analysis.
- Assign the Users involved in this strategic analysis by selecting from the Users Table, and choose the appropriate Role from the Roles Table dropdown to define team member responsibilities. Add a comprehensive Description that outlines the purpose and scope of your competitive analysis.
- Continue with the strategic analysis components by entering detailed information for Threat of Substitution, explaining how substitute products or services might impact your industry position. Add relevant Notes for additional observations or methodology details, and attach supporting files through the Attachments field for research data, market reports, or reference materials.
- Document the Organizational Effects that this analysis may have on your business strategy and operations. Provide a clear Goal Description outlining what you aim to achieve through this competitive analysis.
- Complete the remaining two critical forces by entering comprehensive details for Bargaining Power of Supplier, analyzing how supplier relationships affect your competitive position, and Bargaining Power of Buyers/Customers, evaluating customer influence on pricing and terms. Once all fields are completed, click “Create” to create your Porter’s Five Forces Model.

- **UI Screenshot:** `porters-five-forces-model-dash2.webp` — porters-five-forces-model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash2.webp))

#### Viewing Porter’s Five Forces Model

- When you click the “View” button from the Action column, you access the comprehensive detailed model view that displays all information about a specific Porter’s Five Forces analysis. This view is organized into several sections for easy navigation and thorough review of your strategic assessment.
- The General Details section shows the basic model information including name, status, stage, associated challenge, assigned users, and roles. In the Description section, you can view the current analysis description and add additional details using the “Edit” button.
- The Attachments section shows all files associated with the model including market research, competitor data, and supporting documentation. You can add new attachments using the “Edit” button to include additional research materials. The Organizational Effects section presents the documented impact of this competitive analysis on your organization’s strategy and operations. Use the “Edit” button to include additional organizational effects.
- The Goal Description section displays the analysis objectives and allows you to add more detailed goal descriptions using the “Edit” button.
- The Bargaining Power of Supplier section shows your assessment of supplier influence and market dynamics. You can add additional supplier analysis using the “Edit” button as you gather more information about supplier relationships and market conditions.
- The Bargaining Power of Buyers/Customers section presents your evaluation of customer influence on pricing, terms, and market position. Use the “Edit” button to include additional buyer analysis as customer behavior patterns and market preferences evolve.
- The Threat of Substitution section displays your assessment of substitute products or services and provides an “Edit” button to include additional threat analysis as market conditions change or new substitutes emerge in your industry.
- The Notes section displays all analysis notes and provides an “Edit” button for including additional observations, methodology notes, or important strategic insights that don’t fit in other specific categories.
- Finally, the Comments section enables team collaboration through written communication about the competitive analysis. You can write comments about findings, ask questions about specific competitive forces, or provide updates on market changes. This section also includes the ability to upload attachments directly with your comments.

- **UI Screenshot:** `porters-five-forces-model-dash3.webp` — porters-five-forces-model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash3.webp))

#### Kanban View

- To switch to Kanban View, click the “Kanban View” button at the top of the page. This view organizes Porter’s Five Forces Models in columns based on their current stage or status, with each model appearing as a moveable card containing essential information.
- The Kanban View includes powerful drag and drop functionality that allows you to easily move analysis models between different stages by simply dragging a model card from one column to another.
- In the Kanban view, each card displays the thumbnail image, status, rating, associated challenge, and the Porter’s Five Forces model name. By clicking on the three-dot menu on a specific card, a dropdown appears with options to view, edit, or delete the model.

- **UI Screenshot:** `porters-five-forces-model-dash4.webp` — porters-five-forces-model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash4.webp))

#### Tree View

- To switch to Tree View, click the “Tree View” button at the top of the page. This view presents a hierarchical structure that displays challenges and their associated Porter’s Five Forces Models in an expandable tree format, showing the parent-child relationships clearly.
- The Tree View includes expand/collapse functionality, indicated by the arrow icon next to each challenge name. Clicking the arrow allows you to expand the challenge to reveal its associated models or collapse it to show only the challenge title, making navigation more organized and focused.
- In the Tree view, each challenge appears as a blue header bar with the number of plans indicated. When expanded, it displays the associated models beneath it in card format, showing key details including the model name, status, stage, and rating displayed as stars.

- **UI Screenshot:** `porters-five-forces-model-dash5.webp` — porters-five-forces-model ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 documentation screenshots and 7 product images, Porter’s Five Forces Model uses Planning's shared List/Grid/Kanban/Tree and sectioned Detail layout (notably documenting a clean three-dot action menu on Kanban cards and inline Edit buttons for Attachments and Goal Description). Like the other Planning child models, it relies on prose blocks instead of a visual five-node competitive force diagram.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Porter’s Five Forces Model | `porters-five-forces-model-dash1.webp` | porters-five-forces-model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash1.webp) |
| 2 | Creating Porter’s Five Forces Model | `porters-five-forces-model-dash2.webp` | porters-five-forces-model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash2.webp) |
| 3 | Viewing Porter’s Five Forces Model | `porters-five-forces-model-dash3.webp` | porters-five-forces-model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash3.webp) |
| 4 | Kanban View | `porters-five-forces-model-dash4.webp` | porters-five-forces-model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash4.webp) |
| 5 | Tree View | `porters-five-forces-model-dash5.webp` | porters-five-forces-model | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/porters-five-forces-model-dash/porters-five-forces-model-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 June 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.3** (June 19th 2024) [Added]: Add-on : Porter's Five Forces Model Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Quantitative 1-5 Force Intensity Pentagon Radar & Margin Attractiveness Index

Score each of the five forces numerically (1=Low Threat to 5=Severe Threat) with sub-criteria checklists (e.g., switching costs, supplier concentration), rendering an interactive 5-point Pentagon Radar chart and an overall Industry Attractiveness Score.

### 6.2 [Architecture & API] Link Competitor Profiles, CRM Win/Loss Reasons & Procurement Supplier Concentration

Feed real CRM lost-deal competitor citations into 'Competitive Rivalry' and 'Buyer Power', and pull Procurement single-source vendor concentration metrics directly into 'Bargaining Power of Suppliers'.

### 6.3 [Master HRMS Integration] Talent-Market Five Forces Lens for Compensation & Retention Benchmarking

Support an HR Talent Strategy template inside Master HRMS analyzing labor-market supplier power (scarce specialized engineers), competitor poaching rivalry, and substitute workforce models (AI automation/contractors) to guide Compensation Bands and Recruitment offers.

### 6.4 [Workflow & Automation] Strategic Defense Playbooks & Triggered Executive Reviews

Attach concrete mitigation initiatives whenever any force scores >= 4 (High Threat), automatically creating trackable Planning Charters and scheduling semi-annual reassessment alerts.

### 6.5 [Security & Compliance] Antitrust-Safe Source Logging & Confidential Competitive Dossier Controls

Tag every competitor intelligence attachment with public-source provenance to maintain antitrust compliance, and enforce need-to-know role access on sensitive pricing/rivalry analyses.
