# Business Model — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Business Model |
| **Full Marketplace Title** | Business Model – Dash SaaS Add-On |
| **SEO Positioning Headline** | Business Model Canvas Software for Startup Planning |
| **Slug / Product ID** | `business-model-dash-saas-add-on` (WP ID: `14291`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #139 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 29 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 14 June 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/business-model-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/business-model-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,BusinessModel |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1423 Words |

---

## 2. Core Add-On Function

Business Model brings Alexander Osterwalder's Business Model Canvas methodology into WorkDo Dash SaaS as a Planning-dependent strategic design workspace. It enables founders, product leaders, and business architects to define and iterate on value propositions, customer segments, key partners, revenue streams, and cost structures anchored to time-bound Planning Challenges, complete with multimedia briefings, countdown timers, and multi-view progress tracking.

### Primary Roles & Actors
- **Startup Founder / Managing Director**
- **Business Architect / Product Strategist**
- **Revenue Operations / Finance Lead**
- **Cross-Functional Team Collaborator**

### Key Functional Capabilities
- Mandatory dependency on the Planning Add-On, inheriting System Setup Statuses, Stages, and active deadline-gated Challenges.
- Structured Business Model Canvas capture encompassing Key Partners, Value Propositions, Customer Segments, Revenue Streams, Cost Structure, description, ratings, comments, and supporting file attachments.
- Multimedia model documentation supporting visual Thumbnail uploads and embedded Video playback inside the General section of View Business Model.
- Insight-driven Grid View displaying real-time Challenge deadline countdown timers, comment counts, attachment totals, and assigned user avatars.
- Full four-view portfolio management across List View (with Rating column), Grid View, drag-and-drop stage Kanban View, and Challenge-parented Tree View with print-ready outputs.

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Workflow` · `Assets`

---

## 3. High-Level Add-On Flow

With the Planning Add-On installed and active Challenges/Stages/Statuses configured, strategists click Create in Business Model to link a new canvas to a non-expired Challenge. They upload a thumbnail and optional explainer video, pick System Setup Status and Stage, assign team members and roles, and fill out the Business Model Canvas dimensions alongside research attachments. Stakeholders open View Business Model to play embedded videos and review structured sections, monitor live challenge countdown timers in Grid View, drag models across maturation stages in Kanban View, and inspect parent Challenge groupings via expandable blue headers in Tree View.

```mermaid
flowchart TD
  A["Verify Planning Add-On & Active Challenge Deadline"] --> B["Create Business Model with Video, Thumbnail & Role Assignments"]
  B --> C["Capture Value Propositions, Customer Segments, Partners & Economics"]
  C --> D["Attach Market Research & Validation Evidence Files"]
  D --> E["Monitor Live Challenge Countdown & Comments in Grid View"]
  E --> F["Drag Canvas Across Validation Stages in Kanban View"]
  F --> G["Inspect Challenge Hierarchy in Tree View & Print Canvas"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Business Model Creation & Deadline Check | Strategist clicks Create, chooses a Challenge, assigns Users/Roles, uploads media, and submits Business Model Canvas inputs. | Validates that current date has not passed the Challenge End Date, persists canvas attributes, and binds Planning Status/Stage references. | New model populates Managing Business Models table (Thumbnail, Charter Name, Status, Stage, Challenge, Rating, Actions) and appears in Grid/Kanban/Tree views. |
| Detail Inspection & Video Playback | Team member clicks View on a Business Model row or card. | Fetches General metadata, Description, Attachments, canvas blocks, and video stream source. | Displays full Business Model Details view with native video playback controls, downloadable research attachments, and canvas narrative sections. |
| Grid View Countdown & Engagement Rollup | Product lead switches to Grid View to review active business models. | Calculates remaining time against each linked Challenge's End Date and aggregates total comments, attachments, and assigned users. | Cards render live countdown timers alongside engagement counters for quick bottleneck triage. |
| Kanban Stage Transition | Business architect drags a Business Model card from Ideation to Validated stage column. | Commits updated System Setup Stage ID to the database and recalculates column totals. | Kanban column counter updates immediately and List/Tree views mirror the new stage. |


### Documented State Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 5. Changelog & Version History

- **Published:** 14 June 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.3` | June 19th 2024 | Added | Add-on : Business Model Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] True Interactive 9-Block Visual Canvas Board with Sticky Notes**
   Replace linear form accordions on the View/Edit screen with an authentic 9-block Business Model Canvas spatial grid (Key Partners, Activities, Resources, Value Propositions, Relationships, Channels, Segments, Cost Structure, Revenue Streams) supporting color-coded sticky notes and drag-and-drop grouping.

2. **[Workflow & Automation] Hypothesis Validation Experiments & Pivot Version Snapshots**
   Allow teams to tag individual canvas blocks as 'Assumed', 'Testing', or 'Validated' with linked customer-discovery evidence, and snapshot Business Model v1 -> v2 pivots with side-by-side diff highlighting.

3. **[Architecture & API] Live Unit-Economics Calculator Linked to ERP Revenue & Cost Centers**
   Wire the Revenue Streams and Cost Structure blocks to live Accounting, CRM, and Payroll cost-center figures to model CAC, LTV, gross margin, and break-even headcount directly on the canvas.

4. **[Master HRMS Integration] Map Key Activities & Key Resources to Workforce Capabilities**
   Link the canvas's 'Key Resources' and 'Key Activities' blocks directly to Master HRMS Departments, Job Roles, and Core Competencies so leadership immediately sees hiring or upskilling gaps required to execute a new business model.

5. **[Security & Compliance] IP Confidentiality Watermarks & Export Access Controls**
   Enforce strict role-based read/export permissions on pre-launch business models and stamp printed/PDF canvases with viewer identity and timestamp watermarks to protect proprietary commercial strategy.
