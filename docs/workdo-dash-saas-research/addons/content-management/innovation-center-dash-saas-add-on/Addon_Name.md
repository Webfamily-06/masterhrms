# Innovation Center — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Innovation Center |
| **Full Marketplace Title** | Innovation Center – Dash SaaS Add-On |
| **SEO Positioning Headline** | Innovation Management Software for Idea to Project Flow |
| **Slug / Product ID** | `innovation-center-dash-saas-add-on` (WP ID: `4669`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #79 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 65 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/innovation-center-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/innovation-center-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InnovationCenter |
| **Captured Media Assets** | 12 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 1199 Words |

---

## 2. Core Add-On Function

Innovation Center provides a structured ideation, challenge campaign, and concept evaluation platform inside WorkDo Dash SaaS to crowdsource employee creativity and shepherd promising ideas from concept to execution. Administrators define innovation categories, workflow stages, color-coded statuses, and time-bound challenges (OnGoing, OnHold, Finished), while staff submit multimedia 'Creativities' with role/user visibility controls, ratings, attachments, and discussions. Four distinct visualization modes—List Table, Visual Gallery Grid, Drag-and-Drop Kanban Board, and Hierarchical Tree View—give leadership complete visibility into the organization's innovation funnel.

### Primary Roles & Actors
- **Innovation Program Manager / HR Engagement Lead**
- **Department Heads & Idea Evaluators**
- **Employees / Idea Contributors**
- **Executive Sponsors & Review Committee**

### Key Functional Capabilities
- Full System Setup taxonomy covering Categories, sequential Workflow Stages, and color-coded Statuses
- Challenge campaign management (Manage Challenges & Upcoming Challenges) with 4 top KPI cards (Total Challenges, OnGoing, OnHold, Finished), Position filters, date-range filtering, and inline 'Create Creativity' shortcuts
- Multimedia Creativity submissions linked to specific Challenges, Stage, Status, scoped Users and Roles visibility, banner images/videos, multiple document/image attachments, ratings, and detail pages
- Four interchangeable Creativity browsing lenses: List Table (Thumbnail, Name, Status, Stage, Challenge, Users, Role, Rating), Card-based Grid Gallery, Drag-and-Drop Kanban Board by workflow stage, and Hierarchical Tree View nested under Challenges/Categories
- Built-in peer and evaluator engagement via idea ratings, comments, and structured multi-section detail inspection

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup where administrators configure Innovation Categories, Workflow Stages (e.g., Ideation, Evaluation, Development, Implementation), and color-coded Statuses. Program managers then launch campaigns in Manage Challenges / Upcoming Challenges by setting Challenge Name, End Date, Position (OnGoing, OnHold, Finished), Category (or inline Create category), Explanation, and Notes—tracked via four summary KPI cards. Employees submit ideas under New Creativity (or directly from a Challenge row's Create Creativity shortcut), choosing the parent Challenge, Stage, Status, visibility Users/Roles, description, banner image/video, and multiple file attachments. Evaluators and teams then review, rate, comment on, and advance ideas across List View, Visual Grid Gallery, Drag-and-Drop Kanban View, and Hierarchical Tree View.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Taxonomy Setup Persistence | Admin creates Categories, Stages, and color-coded Statuses in System Setup | Persists lookup metadata for challenge grouping, stage columns, and status badge colors | Populates Challenge and Creativity dropdowns and dynamically renders stage columns in Kanban View |
| Challenge Campaign Creation & KPI Rollup | Manager creates a Challenge with Name, End Date, Position (OnGoing/OnHold/Finished), and Category | Saves campaign record and recalculates counts grouped by Position | Updates the 4 summary cards (Total, OnGoing, OnHold, Finished), lists the challenge in the table, and exposes a 'Create Creativity' row shortcut |
| Creativity Submission & Visibility Scoping | Contributor submits a Creativity linked to a Challenge with banner media, attachments, and selected Users/Roles | Stores idea record, media uploads, initial Stage/Status, and user/role visibility ACLs | Publishes the card across List View, Grid Gallery, Kanban column, and Tree View exclusively to permitted Users and Roles |
| Kanban Stage Drag-and-Drop | Evaluator drags a Creativity card from one stage column (e.g., Ideation) to another (e.g., Evaluation) | Updates the Creativity's stage_id in the database and logs the workflow progression | Persists the new column placement across Kanban, List, and Tree views immediately |
| Hierarchical Tree & Detailed Idea Inspection | User switches to Tree View or clicks View on a Creativity | Groups Creativities hierarchically under parent Challenges/Categories or loads General media banner, Description, attachments, and Rating widgets | Renders expandable Challenge-to-Idea hierarchy or full multimedia evaluation sheet |


### Documented State Transitions
- status from the dropdown loaded from System Setup Status, and pick the stage from the dropdown loaded from Syste

---

## 5. Changelog & Version History

- **Published:** 18 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Innovation Center Add-on : Innovation Center Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Innovation Center Add-on : Innovation Center Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Innovation Center Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] One-Click Idea-to-Project Conversion & Employee Recognition Rewards**
   Close the 'Idea to Project' promise by adding a 'Convert Approved Creativity to Project' action (auto-spawning a Project, initial milestones, and team members) and integrating winning ideas directly with Master HRMS Employee Awards, Kudos points, and Performance Appraisal achievements.

2. **[Workflow & Automation] Weighted Scoring Rubrics, Anonymous Ideation & Auto-Close Deadlines**
   Replace single aggregate star ratings with structured multi-criteria evaluation scorecards (Impact, Feasibility, Cost, Alignment) for judges, allow optional anonymous employee submissions to eliminate hierarchy bias, and auto-transition Challenges to Finished once End Date passes.

3. **[UX & UI] Duplicate Idea Detection & Employee Upvote Leaderboard**
   Suggest visually similar existing Creativities as users type a new title to reduce duplicate submissions, and add an engagement leaderboard highlighting top contributors and trending ideas per Challenge.

4. **[Security & Compliance] Intellectual Property Assignment Notice & Evaluator Role Separation**
   Display a configurable company IP acknowledgment banner on submission forms and restrict Stage transitions/Kanban drag-and-drop strictly to designated Challenge Evaluators rather than allowing any viewer to advance their own idea.
