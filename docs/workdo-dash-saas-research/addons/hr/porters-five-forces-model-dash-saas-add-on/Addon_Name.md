# Porter’s Five Forces Model — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Porter’s Five Forces Model |
| **Full Marketplace Title** | Porter’s Five Forces Model – Dash SaaS Add-On |
| **SEO Positioning Headline** | Porter's Five Forces Software for Industry Competition |
| **Slug / Product ID** | `porters-five-forces-model-dash-saas-add-on` (WP ID: `14504`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #199 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 15 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 June 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/porters-five-forces-model-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/porters-five-model-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,PortersFiveForcesModel |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1199 Words |

---

## 2. Core Add-On Function

Porter’s Five Forces Model extends WorkDo's Planning Add-On to evaluate industry structure and competitive intensity across Michael Porter's five classic forces: Threat of New Entrants, Bargaining Power of Suppliers, Bargaining Power of Buyers, Threat of Substitutes, and Competitive Rivalry, alongside organizational effects and goal descriptions. It centralizes competitor research, attachments, and stage-tracked industry analyses under active business Challenges so executives can defend margins and position strategically.

### Primary Roles & Actors
- **Chief Strategy Officer / Executive Lead**
- **Competitive Intelligence Analyst**
- **Product / Commercial Director**
- **Procurement & Pricing Strategist**

### Key Functional Capabilities
- Built on the Planning Add-On foundation, inheriting System Setup Statuses, Stages, and strict Challenge End Date creation validation.
- Structured competitive force capture encompassing Supplier Bargaining Power, Buyer Bargaining Power, Threat of Substitution, Threat of New Entrants, Competitive Rivalry, Organisational Effects, and Goal Description.
- Inline-editable Detail View displaying General Details, Description, Goal Description, Attachments (competitor dossiers, market research), and uploaded video briefings.
- Competitive Intelligence Grid displaying comment totals, attachment counts, assigned users, and real-time Challenge deadline countdown timers.
- Four coordinated views: List View, Grid View, drag-and-drop stage Kanban View (with three-dot card menus), and Challenge-grouped Tree View.

### Cross-Module Ecosystem Touchpoints
`System Setup`

---

## 3. High-Level Add-On Flow

With the prerequisite Planning Add-On active and Challenges/Stages/Statuses configured, competitive intelligence analysts click Create in Porter’s Five Forces Model, bind the model to a non-expired Planning Challenge, assign collaborating Users and Roles, upload thumbnails, competitor research attachments, and explainer videos, and document all five competitive forces plus organizational effects and goal descriptions. Executives click View to inspect General Details, Description, Attachments, and Goal Description—updating individual sections via inline Edit buttons—while advancing reviews across stage columns in Kanban View (with three-dot quick action menus) and reviewing challenge-level alignment in Tree View.

```mermaid
flowchart TD
  A["Verify Planning Add-On & Active Industry Strategy Challenge"] --> B["Create Five Forces Model & Assign Analysts/Roles"]
  B --> C["Evaluate Supplier Power, Buyer Power & Threat of Substitutes"]
  C --> D["Evaluate Threat of New Entrants, Rivalry & Org Effects"]
  D --> E["Attach Competitor Research, Pricing Data & Explainer Video"]
  E --> F["Inline-Edit Goals/Attachments & Advance Stages via Kanban"]
  F --> G["Inspect Challenge Tree & Print Competitive Positioning Pack"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Competitive Model Creation & Challenge Gate | Analyst submits Create Porter’s Five Forces Model with selected Planning Challenge, Users/Roles, force narratives, and attachments. | Validates Challenge End Date boundary, stores five-force inputs and competitor files, and binds Planning Status and Stage references. | Model registers in Manage Porter’s Five Forces Model table (Thumbnail, Name, Status, Stage, Challenge, Rating, Actions). |
| Sectioned Detail Inspection & Inline Edits | Executive clicks View and uses inline Edit buttons on Attachments or Goal Description sections. | Loads General Details, Description, Attachments, and Goal Description; saves incremental section updates without full-form resubmission. | Updated goal statements and newly uploaded competitor research files display immediately inside the detail view. |
| Kanban Drag-and-Drop & Three-Dot Card Actions | Strategy manager drags a Five Forces card across stage columns or opens the card's three-dot menu. | Persists updated stage/status mapping and reveals contextual View/Edit/Delete operations per card. | Card relocates with updated stage badge, rating, and column counters synced across List, Grid, and Tree views. |
| Challenge-Based Tree Expansion | User toggles Tree View and expands a blue Challenge header bar. | Fetches all Five Forces models mapped to the selected Planning Challenge ID. | Expands child model cards beneath the Challenge header showing count badge and direct action triggers. |


### Documented State Transitions
- Status from the dropdown menu, which fetches options from System Setup, and select the relevant Stage also fetch

---

## 5. Changelog & Version History

- **Published:** 19 June 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.3` | June 19th 2024 | Added | Add-on : Porter's Five Forces Model Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Quantitative 1-5 Force Intensity Pentagon Radar & Margin Attractiveness Index**
   Score each of the five forces numerically (1=Low Threat to 5=Severe Threat) with sub-criteria checklists (e.g., switching costs, supplier concentration), rendering an interactive 5-point Pentagon Radar chart and an overall Industry Attractiveness Score.

2. **[Architecture & API] Link Competitor Profiles, CRM Win/Loss Reasons & Procurement Supplier Concentration**
   Feed real CRM lost-deal competitor citations into 'Competitive Rivalry' and 'Buyer Power', and pull Procurement single-source vendor concentration metrics directly into 'Bargaining Power of Suppliers'.

3. **[Master HRMS Integration] Talent-Market Five Forces Lens for Compensation & Retention Benchmarking**
   Support an HR Talent Strategy template inside Master HRMS analyzing labor-market supplier power (scarce specialized engineers), competitor poaching rivalry, and substitute workforce models (AI automation/contractors) to guide Compensation Bands and Recruitment offers.

4. **[Workflow & Automation] Strategic Defense Playbooks & Triggered Executive Reviews**
   Attach concrete mitigation initiatives whenever any force scores >= 4 (High Threat), automatically creating trackable Planning Charters and scheduling semi-annual reassessment alerts.

5. **[Security & Compliance] Antitrust-Safe Source Logging & Confidential Competitive Dossier Controls**
   Tag every competitor intelligence attachment with public-source provenance to maintain antitrust compliance, and enforce need-to-know role access on sensitive pricing/rivalry analyses.
