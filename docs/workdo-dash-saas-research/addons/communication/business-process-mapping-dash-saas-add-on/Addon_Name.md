# Business Process Mapping — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Business Process Mapping |
| **Full Marketplace Title** | Business Process Mapping – Dash SaaS Add-On |
| **SEO Positioning Headline** | Business Process Mapping Software for Operational Design |
| **Slug / Product ID** | `business-process-mapping-dash-saas-add-on` (WP ID: `9592`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #91 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 56 sales · 4.8/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 February 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/business-process-mapping-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/business-process-mapping-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BusinessProcessMapping |
| **Captured Media Assets** | 8 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 437 Words |

---

## 2. Core Add-On Function

Business Process Mapping equips WorkDo Dash SaaS teams with a visual flowchart and workflow documentation builder to standardize step-by-step operational procedures across departments. Users design named processes with defined start and end points, step descriptions, and role responsibilities, then bind those visual maps directly to active ERP records in Projects, Leads, Deals, Contracts, and Property Management. By pairing visual SOP design with email distribution and public view-only sharing links, it ensures internal teams and external stakeholders follow consistent execution standards.

### Primary Roles & Actors
- **Operations / Process Architect**
- **HR Policy & SOP Manager**
- **Project Manager**
- **Sales / CRM Operations Manager**
- **External Clients & Auditors (via Public Share Link)**

### Key Functional Capabilities
- Visual workflow flowchart builder allowing teams to map step-by-step business procedures with clear titles, start/end boundaries, node links, and step descriptions
- Cross-module contextual binding injecting a dedicated 'Business Mapping' button directly inside Project, Lead, Deal, Property, and Contract modules
- Centralized process library with Search, Filters, and 'Related To' column identifying the exact linked module and sub-module for each process map
- Multi-recipient Send Email action to distribute process details directly to internal teams or external stakeholders
- One-click Copy Link generator creating an unauthenticated public shareable URL so external viewers can inspect standardized workflows without logging in

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `Contract` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Users start on the Business Process Mapping page and click Create to enter a Process Title, Description, and Related Module/Sub-module (such as Project, Lead, Deal, Property, or Contract), then open the visual Workflow Builder to arrange start points, sequential/branching steps, responsibilities, and end points. Once saved, the process appears both in the searchable, filterable Business Process Mapping registry (showing its Related To context) and directly inside the linked ERP module via the auto-injected Business Mapping action button. For distribution and collaboration, owners either click Send Email to dispatch process details to multiple recipient addresses or click Copy Link to copy a public read-only link for external partners or staff who do not hold ERP credentials.

```mermaid
flowchart TD
  A["Click Create on Business Process Mapping Page"] --> B["Define Process Title, Description & Linked Module/Sub-Module"]
  B --> C["Design Visual Flowchart with Start, Steps, Roles & End Nodes"]
  C --> D["Save Process to Searchable & Filterable Registry"]
  D --> E["Expose Contextual Business Mapping Button in Project, Lead, Deal, Property"]
  D --> F["Distribute Process Details via Multi-Recipient Send Email"]
  D --> G["Generate Public Shareable Link via Copy Link"]
  G --> H["External or Non-Logged-In Viewers Inspect Visual Flowchart"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Process Definition & Canvas Creation | User clicks Create, enters Title, Description, Related To module/sub-module, and draws workflow nodes/edges | Validates process metadata, serializes the visual diagram graph structure (nodes, connections, step descriptions), and links foreign module identifiers | Saves the workflow diagram and displays it in the Business Process Mapping list table with Related To metadata |
| Cross-Module Contextual Injection | Business Process Mapping add-on is enabled and a user opens a Project, Lead, Deal, or Property record | Checks module activation hooks and queries process mappings linked to the active module/record context | Renders a dedicated 'Business Mapping' button inside the target module enabling one-click access to the linked operational SOP |
| Email Distribution | User clicks Send Email on a process row and inputs multiple recipient email addresses | Validates email list and dispatches templated process summary emails with diagram reference links via workspace mail transport | Displays email delivery confirmation toast and notifies all listed recipients |
| Public Link Generation | User clicks Copy Link in the process row actions | Generates/retrieves a tokenized public view URL bypassing standard ERP session authentication | Copies the public URL to clipboard with confirmation feedback, allowing any link holder to view the flowchart read-only |
| Search & Module Filtering | User types in Search or applies module/sub-module Filters on the registry page | Filters stored process mappings by title keywords and Related To module taxonomy | Refreshes the process table showing matching workflows and row action menus (View, Edit, Send Email, Copy Link, Delete) |


---

## 5. Changelog & Version History

- **Published:** 15 February 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Business Process Mapping Add-on : Business Process Mapping Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Business Process Mapping Add-on : Business Process Mapping Updated |
| `v3.5` | February 16th 2024 | Added | Add-on : Business Process Mapping Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Expiring, Passcode-Protected & Revocable Public Share Links**
   Replace permanent unauthenticated public URLs—which risk leaking proprietary HR/finance SOPs if forwarded—with revocable signed share links supporting optional expiration dates, passcodes, domain restrictions, and view access logs.

2. **[Workflow & Automation] Executable BPMN 2.0 Flows with Live Step Status & SLA Tracking**
   Evolve diagrams from static visual documentation into executable process instances where each node maps to an actual Master HRMS approval or task, lighting up active/completed/bottlenecked steps in real time on the canvas.

3. **[Master HRMS Integration] Bind HR Lifecycle SOPs Directly to Onboarding, Payroll & Exit Modules**
   Extend the 'Business Mapping' button beyond Project/CRM/Property into Master HRMS Recruitment, Onboarding, Payroll Run, and Offboarding screens, paired with mandatory employee SOP acknowledgment sign-offs.

4. **[UX & UI] Swimlane Role Layouts, Version History & SVG/PDF Export**
   Add horizontal/vertical role swimlanes (Employee, Manager, HR, Finance), version snapshots with visual diff rollback for compliance audits, and one-click high-resolution SVG/PNG/PDF export.
