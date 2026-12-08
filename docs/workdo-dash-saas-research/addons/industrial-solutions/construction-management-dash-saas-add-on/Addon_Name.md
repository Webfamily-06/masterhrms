# Construction Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Construction Management |
| **Full Marketplace Title** | Construction Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Construction ERP Software for Project Cost Management |
| **Slug / Product ID** | `construction-management-dash-saas-add-on` (WP ID: `20325`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #109 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 44 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 February 2025 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/construction-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/construction-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ConstructionManagement |
| **Captured Media Assets** | 8 Product Images · 12 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 2010 Words |

---

## 2. Core Add-On Function

The Construction Management add-on tracks civil and building project sites, on-site material inventories, supplier deliveries (pickings), inter-site material transfers (internal pickings), categorized material scraps, quality/safety site inspections, and regulatory compliance resolution. It enforces closed-loop stock accountability—automatically decrementing site material quantities upon picking and reducing internal picking balances when scrap is logged. Executive dashboards expose site lifecycle distribution, partner activity performance, and 6-month inspection and material consumption trends.

### Primary Roles & Actors
- **Construction Site Manager**
- **Materials & Logistics Coordinator**
- **Site Quality / Safety Inspector**
- **Project Partner / Subcontractor**

### Key Functional Capabilities
- Construction Dashboard with Active/Completed site KPIs, Sites Status Distribution chart (Active, Completed, Planned), Partner Performance chart, and 6-Month Construction Trend chart (Inspections, Materials, Sites)
- System Setup managing Active/Inactive taxonomies for Material Units, Site Inspection Types, and Site Compliance Types
- Construction Site hub tracking Planned/In Progress/Completed sites, timelines, assigned users, and a consolidated Site Detail view displaying counts and inline tables for Inspections and Materials
- Closed-loop Material Lifecycle: Site Material inventory, Material Pickings (Pending/In Progress/Completed/Cancelled—auto-decrementing material stock), Inter-Site Internal Pickings, and categorized Material Scraps (auto-decrementing picking balances)
- Site Inspections (Scheduled, In Progress, Completed, Cancelled with inspector contact details) linked to downstream Site Compliance resolution records (Approved, Pending, In Progress)

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Project admins establish foundational Material Units, Site Inspection Types, and Site Compliance Types in System Setup before creating Construction Sites (Planned, In Progress, or Completed) with assigned project teams. Site managers catalog Construction Materials with unit costs and stock quantities; as work progresses, Material Pickings draw stock out of inventory (automatically decreasing available quantity) and Internal Pickings transfer surplus materials between job sites. Leftover or damaged items from construction, pickings, or internal pickings are recorded as categorized Material Scraps (automatically reducing internal picking balances and documenting reuse conditions). Concurrently, inspectors schedule and complete Site Inspections whose findings generate linked Compliance records tracked from Pending and In Progress through Approved.

```mermaid
flowchart TD
  A["Setup Material Units, Inspection Types & Compliance Types"] --> B["Create Construction Sites & Assign Site Teams"]
  B --> C["Register Site Construction Materials & Costs"]
  C --> D["Create Material Pickings (Auto-Decrease Site Stock)"]
  D --> E["Execute Inter-Site Internal Pickings"]
  E --> F["Log Categorized Material Scraps (Adjust Balances)"]
  B --> G["Conduct Site Inspections & Track Compliance Approval"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Site Material Picking Deduction | Logistics coordinator creates a Material Picking referencing a Construction Site material and quantity | Validates stock availability, persists delivery status (Pending, In Progress, Completed, Cancelled), and subtracts picked quantity from the parent Construction Material stock | Decreases remaining material quantity automatically on the Construction Materials ledger and updates site resource summaries |
| Internal Picking Scrap Adjustment | Site engineer logs a Material Scrap referencing an active Internal Picking source | Categorizes scrap by origin source, computes net retained transfer balance, and decrements the linked Internal Picking quantity | Populates the source-segregated column on the Material Scraps board and updates the Internal Picking balance |
| Consolidated Site Detail Inspection | Manager clicks View on a Construction Site row | Aggregates site metadata, summary metric counts, linked Site Inspections, and Construction Materials into a unified context | Renders the Site General overview with inline Create/Edit/Delete controls for inspections and materials without leaving the site screen |
| Inspection-to-Compliance Tracking | Inspector completes a Scheduled Site Inspection and Compliance Officer creates a linked Compliance record | Binds Site, Inspection Name, and System-Setup Compliance Type and tracks state across Pending, In Progress, and Approved | Updates the 6-Month Construction Trend chart on the dashboard and maintains an auditable resolution register per job site |


### Documented State Transitions
- status from the dropdown like “Pending”, “In Progress”, “Completed”, “Cancelled” and Description ensuring materi
- status from the dropdown like “Scheduled”, “In Progress”, “Completed”, “Cancelled”, the inspector’s name, email,

---

## 5. Changelog & Version History

- **Published:** 12 February 2025 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Construction Management Add-on : Construction Management Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Construction Management Add-on : Construction Management Updated |
| `v6.3` | May 14th 2025 | Updated | Add-on : Construction Management Updated |
| `v5.9` | February 19th 2025 | Added | Add-on : Construction Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] BOQ (Bill of Quantities), Budget vs. Actual Cost Variance & WBS Milestones**
   Add project Bill of Quantities budgets per Construction Site so Material Pickings, Scrap losses, and subcontractor costs automatically compute real-time budget burn and flag material overruns before picking approval.

2. **[Architecture & API] Bi-Directional Sync with Core Projects, Purchase Orders & Equipment Rentals**
   Link Construction Sites directly to WorkDo Projects tasks/Gantt schedules and auto-generate supplier Purchase Orders when site material quantities drop below critical reorder thresholds.

3. **[Security & Compliance] Geo-Tagged Inspection Photos, Non-Conformance Corrective Actions & Digital Sign-Off**
   Require GPS-stamped photo evidence and mandatory safety checklist sign-offs on Site Inspections and prevent a Construction Site from moving to Completed while open Pending Compliance issues exist.

4. **[Master HRMS Integration] Site Crew Geofenced Attendance, Subcontractor Safety Inductions & Labor Costing**
   Integrate assigned site users with Master HRMS geofenced mobile clock-ins, OSHA/safety training badge verification, and daily crew labor allocation per Construction Site.
