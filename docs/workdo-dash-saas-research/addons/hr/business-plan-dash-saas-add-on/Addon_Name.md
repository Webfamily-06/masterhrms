# Business Plan — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Business Plan |
| **Full Marketplace Title** | Business Plan – Dash SaaS Add-On |
| **SEO Positioning Headline** | Business Plan Software for Investor-Ready Documents |
| **Slug / Product ID** | `business-plan-dash-saas-add-on` (WP ID: `14413`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #113 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 41 sales · 4.8/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 June 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/business-plan-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/business-plan-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,BusinessPlan |
| **Captured Media Assets** | 6 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 1343 Words |

---

## 2. Core Add-On Function

Business Plan extends the Planning Add-On to help founders, corporate strategy teams, and business unit leaders author investor-ready and funding-grade strategic plans. It structures executive summaries, company descriptions, market analyses, budgets, financial projections, funding requirements, and marketing strategies inside deadline-bound Challenges with multimedia attachments and printable outputs.

### Primary Roles & Actors
- **Founder / Chief Executive Officer**
- **Finance Director / FP&A Analyst**
- **Corporate Strategy Lead**
- **Board Member / External Investor Reviewer**

### Key Functional Capabilities
- Built on top of Planning Add-On's Challenges, Statuses, and Stages with automatic blocking of creation after Challenge End Dates.
- Comprehensive investor-plan structure covering Executive Summary, Company Description, Market Analysis, Marketing Strategy, Budget, Financial Projections, and Funding Requirements.
- Support for Thumbnail visual identity, embedded explanatory Video playback on the View page, and multi-file Attachments (market research, financial models).
- Multi-user collaboration via Users and Roles dropdown assignment during plan authoring.
- Full 4-view navigation suite: List View (displaying Budget column), visual Grid View, drag-and-drop stage Kanban View, and hierarchical Challenge Tree View with print-ready formatting.

### Cross-Module Ecosystem Touchpoints
`Projects` · `Sales` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Prerequisites require installing the Planning Add-On and configuring active Challenges, Stages, and Statuses. Executives click Create in Business Plan, enter the plan Charter Name, pick a valid active Challenge, upload thumbnail and presentation videos, select Status/Stage, assign collaborating Users and Roles, and populate strategic and financial narrative blocks alongside supporting financial attachments. Reviewers open the View Business Plan screen to watch embedded pitch videos, inspect General/Description/Attachments/Financial sections, advance plan maturity via Kanban drag-and-drop, and print formalized copies for investor or board meetings.

```mermaid
flowchart TD
  A["Ensure Active Planning Challenge & System Setup Stages"] --> B["Create Business Plan Linked to Non-Expired Challenge"]
  B --> C["Upload Pitch Video, Thumbnail & Financial Research Files"]
  C --> D["Author Executive Summary, Market Analysis, Budget & Projections"]
  D --> E["Assign Executive Authors & Collaborator Roles"]
  E --> F["Review Multi-Section Detail Page & Advance via Kanban"]
  F --> G["Generate Print-Ready Investor & Board Document"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Business Plan Authoring & Validation | Author submits the Create Business Plan form with Charter Name, Challenge, Budget, Status, Stage, Users, Roles, and media uploads. | Validates Challenge End Date constraint, stores video/thumbnail/document blobs, and binds user/role assignments from core user tables. | Plan is added to Managing Business Plan table with Thumbnail, Creativity Name, Status, Stage, Challenge, and Budget columns. |
| Rich Detail & Video Playback View | Stakeholder clicks View on a Business Plan entry. | Fetches structured plan metadata, narrative blocks, attachment manifests, and streams uploaded presentation video. | Renders Business Plan Details page featuring General summary with native video playback controls, full Description, and downloadable Attachments. |
| Stage Update via Kanban Drag-and-Drop | Executive moves a Business Plan card from Draft to Investor Review column on the Kanban board. | Persists updated System Setup Stage assignment and recalculates stage card counts and assigned-user tallies. | Kanban board reflects new stage position immediately and updates status across List, Grid, and Tree views. |
| Challenge Tree Exploration | User activates Tree View to review strategic alignment across initiatives. | Groups Business Plan records beneath parent Planning Challenge nodes. | Displays hierarchical Challenge-to-Business-Plan tree with quick View/Edit/Delete actions per plan. |


### Documented State Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 5. Changelog & Version History

- **Published:** 18 June 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Business Plan Add-on : Business Plan Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Bussines Plan Add-on : Bussines Plan Updated |
| `v4.3` | June 19th 2024 | Added | Add-on : Business Plan Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Interactive 3-to-5 Year Financial Projection Tables & Live Accounting Actuals**
   Replace static prose financial projections with an embedded spreadsheet-style P&L, Cash Flow, and Headcount Cost modeling engine that pulls historical baseline actuals directly from Accounting and Payroll.

2. **[UX & UI] Branded PDF/DOCX Investor Pitch Book & Scenario Comparison**
   Upgrade basic browser printing to an automated branded PDF Executive Deck generator with table of contents, cover page, financial charts, and Base/Best/Worst-case scenario tabs.

3. **[Security & Compliance] Watermarked External Investor Data Room Links with Expiry**
   Allow founders to share read-only, passcode-protected, viewer-watermarked Business Plan links with prospective investors or lenders with view analytics and expiration dates rather than exporting static unprotected PDFs.

4. **[Workflow & Automation] Section-Level Sign-Offs & Milestone Tracking Against Plan Assumptions**
   Assign individual sections (Market Analysis -> CMO, Financial Projections -> CFO, Hiring Plan -> CHRO) with completion percentages and automated quarterly variance check-ins comparing actual ERP performance to plan forecasts.

5. **[Master HRMS Integration] Workforce Headcount & Compensation Forecast Linking**
   Tie the Business Plan's staffing growth roadmap directly into Master HRMS Headcount Planning and Recruitment Requisitions so planned hires automatically compute fully loaded salary/benefits projections and open approved roles by quarter.
