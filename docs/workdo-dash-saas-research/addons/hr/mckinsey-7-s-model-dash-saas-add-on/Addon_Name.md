# McKinsey 7-S Model — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | McKinsey 7-S Model |
| **Full Marketplace Title** | McKinsey 7-S Model – Dash SaaS Add-On |
| **SEO Positioning Headline** | McKinsey 7S Framework Software for Organisation Review |
| **Slug / Product ID** | `mckinsey-7-s-model-dash-saas-add-on` (WP ID: `14225`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #171 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 21 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 13 June 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/mckinsey-7-s-model-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/mckinsey-7-s-model-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,McKinseyModel |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1283 Words |

---

## 2. Core Add-On Function

McKinsey 7-S Model extends the Planning Add-On into an organizational design and change-readiness diagnostic workspace covering all seven interdependent alignment elements: Strategy, Structure, Systems, Staff, Skills, Style, and Shared Values. Particularly valuable for HR transformation, mergers, and scaling companies, it helps executives document where hard elements (Strategy, Structure, Systems) and soft elements (Shared Values, Style, Staff, Skills) drift out of sync under specific business Challenges.

### Primary Roles & Actors
- **Chief Human Resources Officer (CHRO) / OD Director**
- **Chief Executive Officer / Transformation Lead**
- **Management Consultant / HR Business Partner**
- **Department Heads & Change Champions**

### Key Functional Capabilities
- Dependent on the Planning Add-On for deadline-bound Challenges, System Setup Statuses, and workflow Stages.
- Holistic 7-element organizational assessment capturing Strategy, Structure, Systems, Staff, Skills, Style, and Shared Values alongside scope descriptions and ratings.
- Rich multimedia and file repository supporting Thumbnail previews, Video briefings, organizational charts, and research Attachments.
- Strategic Grid View surfacing assigned collaborators, comment counts, attachment totals, and real-time Challenge deadline countdowns.
- Multi-view workspace supporting List View, Grid View, drag-and-drop stage Kanban View, Challenge-parented Tree View, and print-ready transformation reports.

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

After installing Planning and establishing active transformation Challenges, Statuses, and Stages, OD leaders click Create in McKinsey 7-S Model, bind the diagnostic to a non-expired Challenge, upload an org-chart thumbnail or leadership briefing video, assign participating Users and Roles, and populate assessments across all seven 7-S pillars plus supporting attachments. Stakeholders click View to play leadership videos and review General, Description, Attachments, and 7-S alignment findings, drag assessments through maturity stages on the Kanban board, trace alignment against overarching corporate Challenges in Tree View, and print review packs.

```mermaid
flowchart TD
  A["Confirm Planning Add-On & Active Transformation Challenge"] --> B["Create 7-S Diagnostic Model with Assigned OD Stakeholders"]
  B --> C["Assess Hard Elements: Strategy, Structure & Systems"]
  C --> D["Assess Soft Elements: Staff, Skills, Style & Shared Values"]
  D --> E["Attach Org Charts, Culture Surveys & Leadership Videos"]
  E --> F["Review Multi-Section Model & Track Stages in Kanban View"]
  F --> G["Inspect Challenge-Based 7-S Tree & Print Alignment Report"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| 7-S Model Creation & Challenge Gate | OD Director submits Create McKinsey 7-S Model selecting a Challenge, Status, Stage, Users, Roles, and 7-S assessment content. | Validates Challenge End Date constraint, saves seven-element fields and org-chart attachments, and links Planning taxonomy references. | Model registers in Managing the McKinsey Model table (Thumbnail, Charter Name, Status, Stage, Challenge, Rating, Actions). |
| Organizational Assessment Inspection | Executive clicks View on a 7-S model record. | Loads General header with video playback controls, scope Description, downloadable org-chart Attachments, and all seven alignment sections. | Presents consolidated view of hard and soft organizational diagnostics for executive review and printing. |
| Kanban Workflow Progression | Transformation lead drags a 7-S card across stage columns (e.g., Baseline Audit -> Realignment Plan). | Persists updated System Setup Stage ID and refreshes card count indicators and assigned-user badges. | Kanban board updates stage totals immediately and propagates stage changes to List, Grid, and Tree views. |
| Challenge-Based 7-S Tree Mapping | HR partner switches to Tree View and expands a transformation Challenge bar. | Queries all McKinsey 7-S models scoped to that Challenge ID. | Expands child 7-S cards showing alignment diagnostics directly mapped beneath the corporate Challenge. |


### Documented State Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 5. Changelog & Version History

- **Published:** 13 June 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.3` | June 19th 2024 | Added | Add-on : McKinsey 7-S Model Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Auto-Populate Structure, Staff & Skills Directly From Live Master HRMS Data**
   Turn McKinsey 7-S into a living HR Organizational Design powerhouse in Master HRMS by auto-hydrating 'Structure' from live Org Charts/span-of-control metrics, 'Staff' from headcount/demographics/turnover analytics, and 'Skills' from Employee Competency Matrices & Training completion rates.

2. **[UX & UI] Interactive 7-S Alignment Network Diagram & As-Is vs. To-Be Gap Matrix**
   Add an interactive heptagonal 7-S network graph with Shared Values at the center, color-coding connecting edges (green aligned, amber strained, red misaligned) based on 1-5 pairwise consistency scores alongside side-by-side Current vs. Target state columns.

3. **[Workflow & Automation] Employee Pulse Survey Integration for 'Style' & 'Shared Values' Evidence**
   Feed anonymized culture pulse survey scores and manager 360-feedback trends into the 'Style' and 'Shared Values' nodes automatically so executives assess cultural alignment using employee data rather than purely top-down assumptions.

4. **[Security & Compliance] Restructuring Confidentiality ACLs & Board-Level Audit History**
   Because 7-S reviews frequently accompany reorganizations or mergers, enforce strict workspace-independent ACL encryption so sensitive Structure/Staff scenarios remain invisible to standard HR admins until explicitly published.

5. **[Architecture & API] Link Misalignment Findings Directly to Change-Management Projects & Requisitions**
   Allow clicking any red-flagged 7-S element (e.g., Skills gap or Systems bottleneck) to spawn linked Training programs, Recruitment headcount requisitions, or IT transformation Charters with bidirectional status sync.
