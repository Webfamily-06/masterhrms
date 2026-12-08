# Pipedrive — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Pipedrive |
| **Full Marketplace Title** | Pipedrive – Dash SaaS Add-On |
| **SEO Positioning Headline** | Pipedrive CRM Integration for Deal Pipeline Management |
| **Slug / Product ID** | `pipedrive-dash-saas-add-on` (WP ID: `24895`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #320 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/pipedrive-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/pipedrive-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Pipedrive |
| **Captured Media Assets** | 8 Product Images · 13 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 1796 Words |

---

## 2. Core Add-On Function

Deeply integrates Pipedrive CRM into WorkDo Dash SaaS via an API Token so sales teams can manage their entire Pipedrive setup—Pipelines, Stages, colour-coded Lead Labels, Persons, Organizations, Leads, Deals (List and Kanban views), Activities, Notes, Files, Products (with full discount/tax calculations), and Sales Goals progress—inside Dash SaaS while selectively pulling Pipedrive Leads and Deals directly into the native WorkDo CRM module with one-click Sync tracking. Priced at $39 (3 sales), it is one of the deepest bidirectional CRM bridges in Batch 6.

### Primary Roles & Actors
- **Sales Operations / CRM Administrator**
- **Account Executive / Sales Rep**
- **Sales Manager (Goal & Pipeline Oversight)**
- **Finance / Revenue Operations Analyst**

### Key Functional Capabilities
- System Settings > Pipedrive configuration with Enable Pipedrive Integration toggle, API Token entry, Save Changes, and a dedicated Refresh Pipedrive Data manual sync button
- Complete Pipedrive System Setup taxonomy CRUD: Pipelines, Pipeline-grouped Stages, colour-coded Lead Labels, Persons (name, email, phone), and Organizations (name, address)
- Manage Leads workspace (Title, Person, Organization, Value, Expected Close, Sync Status, Search) featuring a one-click Sync button that imports a Pipedrive Lead into WorkDo's native CRM module, transitions Sync Status to Synced, and hides duplicate Sync actions
- Manage Deals workspace supporting both searchable List View and stage-grouped Kanban View, plus Deal-level Activities (subject, type, due date, completion status), internal Notes, File attachments, and linked Products with automated Subtotal, Net Amount, Tax, and Total calculations
- Manage Products catalog (name, code, unit, tax %, pricing) and Manage Goals performance console displaying Progress Overview bars (current progress, target, remaining count), Goal Information, Timeline (start/end/duration), and Assignment cards

### Cross-Module Ecosystem Touchpoints
`Account` · `CRM` · `System Setup` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins under System Settings > Pipedrive, where the admin activates the Enable Pipedrive Integration toggle, pastes their Pipedrive API Token, clicks Save Changes, and can invoke Refresh Pipedrive Data anytime to synchronize remote records. Administrators manage foundational structures inside Pipedrive System Setup—creating or reviewing Pipelines, Stages, colour-coded Lead Labels, Persons, and Organizations—and maintain product pricing under Manage Products. Sales reps track opportunities under Manage Leads (clicking Sync on any lead to import it directly into the native WorkDo CRM module, updating its badge to Synced) and manage active revenue inside Manage Deals using either the table List View or visual stage Kanban View, logging follow-up Activities, internal Notes, File attachments, and line-item Products with auto-computed discounts and taxes. Sales leaders inspect quota attainment under Manage Goals, opening Goal Details to inspect the live Progress Overview bar, remaining targets, timeline, and user/team assignments.

```mermaid
flowchart TD
  A["Enable Pipedrive Toggle and Save API Token in Settings"] --> B["Sync or Configure Pipelines Stages Labels Persons and Orgs"]
  B --> C["Manage Leads and Click Sync to Import into Native CRM"]
  B --> D["Manage Deals in List or Stage Kanban View"]
  D --> E["Log Activities Notes Files and Taxed Deal Products"]
  D --> F["Track Sales Targets in Manage Goals Progress Overview"]
  F --> G["Manual Refresh Pipedrive Data Keeps Records Aligned"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Pipedrive Token & Manual Data Refresh | Admin toggles Enable Pipedrive Integration, enters API Token, saves, or clicks Refresh Pipedrive Data | Authenticates with Pipedrive REST API and pulls Pipelines, Stages, Labels, Persons, Organizations, Leads, Deals, Products, and Goals into Dash SaaS | Populates all Pipedrive System Setup and operational pages with synchronized sales records |
| One-Click Lead Sync to WorkDo CRM | Sales rep clicks the Sync icon on an unsynced lead row in Manage Leads and completes the CRM mapping form | Copies Pipedrive lead attributes into WorkDo's native CRM Leads table and marks the Pipedrive lead mapping as synchronized | Updates the Sync Status column to Synced and automatically hides the Sync button on that row to prevent duplicate imports |
| Deal Stage Kanban & Product Financials | Rep switches Manage Deals to Kanban View or links Products with quantity, unit price, discount, and tax percentage to a deal | Groups deals by configured Pipeline Stages and automatically computes line-item Subtotal, Net Amount, Tax, and Grand Total synced to Pipedrive | Renders visual stage columns alongside real-time financial deal totals, activity history, internal notes, and file attachments |
| System Setup Entity Creation | Admin creates a Pipeline, Stage (assigned to Pipeline), colour-coded Lead Label, Person, or Organization | Calls corresponding Pipedrive API create endpoint and updates relational picklists across Lead and Deal modals | Makes newly created stages, labels, persons, and organizations immediately selectable when authoring leads or deals |
| Sales Goal Progress Tracking | Sales manager clicks View on a goal row in Manage Goals | Fetches Pipedrive Goal metrics, calculates current progress vs target and remaining count, and aggregates duration/assignment metadata | Displays the Goal Details dashboard featuring a visual Progress Overview completion bar, Goal Information parameters, Timeline card, and Assignment panel |


### Documented State Transitions
- Stage from the dropdown
- status from the dropdown

---

## 5. Changelog & Version History

- **Published:** 24 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.5` | May 13th 2026 | Updated | Add-on : Pipedrive Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Pipedrive Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Pipedrive Webhooks v2 for Real-Time Incremental Sync and OAuth 2.0 Auth**
   Relying on a personal API Token and manual Refresh Pipedrive Data button causes sync drift and exposes the admin's full Pipedrive scope. Adopt Pipedrive OAuth 2.0 plus Webhooks v2 (`updated.deal`, `added.lead`, `updated.activity`) to keep Deal Kanban stages and Goals live without full re-pulls.

2. **[Workflow & Automation] Support Bulk Lead/Deal Sync and Bidirectional Stage Change Propagation Back to WorkDo CRM**
   Currently reps click Sync one lead at a time and once marked Synced, subsequent Pipedrive stage or value edits do not automatically re-sync into WorkDo CRM. Add bulk selection sync plus a Re-Sync/Continuous Two-Way Sync mode keeping Won/Lost deals aligned with WorkDo Invoices.

3. **[UX & UI] Enable Interactive Drag-and-Drop Deal Movement on Kanban and Win/Loss Reason Capture**
   Upgrade the Deal Kanban View with optimistic drag-and-drop stage transitions, weighted pipeline value totals per stage column, and a Won/Lost modal capturing Pipedrive `lost_reason`.

4. **[Master HRMS Integration] Feed Pipedrive Sales Goals Attainment & Closed-Won Deals into HRMS Performance & Commission Payroll**
   In Master HRMS, link Pipedrive Deal owners and Goal assignees to Employee IDs so monthly Goal attainment percentages (already tracked in Pipedrive Goals) flow directly into employee Performance Appraisals and automated tiered sales commission calculations in Payroll.
