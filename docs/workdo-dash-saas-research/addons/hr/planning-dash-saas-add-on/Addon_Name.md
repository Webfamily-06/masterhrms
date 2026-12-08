# Planning — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Planning |
| **Full Marketplace Title** | Planning – Dash SaaS Add-On |
| **SEO Positioning Headline** | Strategic Planning Software for Business Goal Tracking |
| **Slug / Product ID** | `planning-dash-saas-add-on` (WP ID: `13386`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #76 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 66 sales · 5/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 22 May 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/planning-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/planning-module-detailed-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning |
| **Captured Media Assets** | 7 Product Images · 9 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 1384 Words |

---

## 2. Core Add-On Function

Planning serves as the foundational strategic-initiative hub in WorkDo Dash SaaS, providing shared master taxonomy (Categories, Stages, Statuses), time-bound business Challenges, and multi-view Strategic Charters. Crucially, it also acts as the mandatory architectural parent engine for seven dependent strategy framework add-ons (Marketing Plan, Business Plan, Business Model, SWOT, McKinsey 7-S, PESTEL, PEST, and Porter's Five Forces), enforcing deadline-gated charter governance across all of them.

### Primary Roles & Actors
- **Executive / Strategy Director**
- **Department Head / Initiative Owner**
- **Cross-Functional Project Contributor**
- **PMO / Workspace Administrator**

### Key Functional Capabilities
- Shared System Setup hub managing Categories, workflow Stages, and Statuses consumed both internally and across all dependent strategic framework add-ons.
- Time-bound Manage Challenges registry with Category assignment, End Date/Time deadlines, and Position lifecycle filters (Ongoing, OnHold, Finished).
- Deadline-enforced Manage Charters workflow strictly blocking new charter creation once the current date exceeds the parent Challenge's End Date.
- Rich Strategic Charter detail view organized into editable sections covering General Details, Description, Attachments, Organisational Effects, Goal Description, assigned Users/Roles, and performance Rating.
- Four synchronized visualization modes for Charters: tabular List View, visual card Grid View, drag-and-drop stage Kanban View, and Challenge-grouped hierarchical Tree View.

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Administrators configure System Setup by defining Categories, ordered workflow Stages, and Status options. Strategy leads then create time-bound Challenges specifying name, category, End Date/Time, and Position (Ongoing, OnHold, Finished). Before a Challenge's deadline expires, initiative owners create linked Strategic Charters assigning users, roles, status, stage, thumbnail, attachments, organizational effects, and goal descriptions. Teams collaborate via the sectioned View Charter Details page (with inline per-section Edit buttons) and manage portfolio execution across List, Grid, drag-and-drop stage Kanban, and Challenge-parented Tree views.

```mermaid
flowchart TD
  A["Configure Categories, Stages & Statuses in System Setup"] --> B["Create Time-Bound Challenge with End Date & Position"]
  B --> C{"Current Date Within Challenge End Date?"}
  C -->|"No"| D["Block Charter Creation for Expired Challenge"]
  C -->|"Yes"| E["Create Strategic Charter with Users, Roles, Effects & Goals"]
  E --> F["Collaborate via Sectioned Detail View & Attachments"]
  F --> G["Track Across List, Grid, Drag-Drop Kanban & Challenge Tree Views"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| System Setup Master Configuration | Admin creates Categories, Stages, and Statuses under Planning System Setup. | Persists shared strategic taxonomies exposed via relational dropdowns to Challenges, Charters, and all 7 dependent strategy add-ons. | Configured Stages immediately render as Kanban board columns, and Categories/Statuses populate creation forms platform-wide. |
| Challenge Deadline Enforcement | User opens Create Charter and selects a Challenge from the dropdown. | Evaluates server/client timestamp against the selected Challenge's End Date/Time boundary. | Permits charter creation for active challenges within window, or restricts/blocks creation if the current date has passed the Challenge End Date. |
| Sectioned Charter Editing & Attachments | Collaborator opens View Charter Details and clicks Edit on Organisational Effects, Goal Description, Description, or Attachments. | Updates targeted charter attributes and persists uploaded document attachments without overwriting unrelated charter sections. | Detail view refreshes the modified section inline with download links for newly attached files. |
| Kanban Drag-and-Drop & Tree Switching | Strategy owner drags a Charter card across stage columns in Kanban View or switches to Tree View. | Updates the Charter's Stage foreign key via async mutation and recalculates per-stage counts, or builds parent-Challenge -> child-Charter hierarchy. | Card relocates with updated stage badge and counter, while Tree View groups all charters visually under their parent Challenge headers. |


### Documented State Transitions
- Stage from their respective dropdowns (both lists are automatically populated from your System Setup configurat

---

## 5. Changelog & Version History

- **Published:** 22 May 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Planning Add-on : Planning Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Planning Add-on : Planning Updated |
| `v4.2` | May 27th 2024 | Added | Add-on : Planning Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Consolidate Strategy Frameworks into Plugin Templates Under One Planning Engine**
   Instead of shipping 7 separate paid clone modules that duplicate List/Grid/Kanban/Tree CRUD tables, refactor Planning into a unified Strategic Canvas platform where SWOT, PESTEL, Business Model, and 7-S are composable JSON-schema templates attached to the same Challenge.

2. **[Workflow & Automation] Graceful Challenge Extensions, Approval Gates & Charter-to-Project Conversion**
   Replace hard binary blocking past Challenge End Date with admin-overridable extension requests, add stage-gate sign-offs before advancing Kanban stages, and add a 'Convert Charter to Project' button that spawns live Tasks and milestones.

3. **[UX & UI] Executive Strategy Portfolio Roadmap & Cross-Framework Traceability**
   Provide a Gantt/timeline roadmap plotting Challenges against Charters and linked framework models, plus side-by-side comparison and PDF board-pack export combining multiple frameworks under one Challenge.

4. **[Security & Compliance] Version History Snapshots & Granular Charter Visibility Controls**
   Add document versioning with diff tracking whenever Organisational Effects or Goals are edited, and enforce confidential-initiative ACLs so M&A or restructuring charters remain visible only to explicitly assigned Users and Roles.

5. **[Master HRMS Integration] Cascade Strategic Charters into Departmental OKRs & Workforce Plans**
   Link Master HRMS Performance Goals/OKRs directly to active Planning Challenges and Charters so every department head and employee can trace how quarterly individual objectives roll up into corporate strategic initiatives.
