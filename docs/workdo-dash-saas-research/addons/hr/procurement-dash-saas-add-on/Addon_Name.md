# Procurement — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Procurement |
| **Full Marketplace Title** | Procurement – Dash SaaS Add-On |
| **SEO Positioning Headline** | Procurement ERP Software for Purchase Requisition Control |
| **Slug / Product ID** | `procurement-dash-saas-add-on` (WP ID: `16026`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #70 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 73 sales · 4.8/5 (12 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 23 July 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/procurement-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/procurement-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Procurement |
| **Captured Media Assets** | 9 Product Images · 27 Documentation Screenshots |
| **Documentation Depth** | 25 Sections · 3270 Words |

---

## 2. Core Add-On Function

Procurement orchestrates the full upstream sourcing and vendor acquisition lifecycle—from publishing structured RFx solicitations (RFI, RFQ, RFP) on a branded public vendor portal to evaluating bids, scheduling vendor interviews, and converting selected bidders into formal RFx Vendors. Architecturally modeled on an ATS-like pipeline adapted for supplier acquisition, it gives procurement teams transparent funnel visibility, Kanban bid tracking, and standardized vendor onboarding.

### Primary Roles & Actors
- **Procurement Manager / Buyer**
- **Procurement Staff / Bid Evaluator**
- **External Vendor / Supplier Applicant**
- **Contract & Finance Approver**

### Key Functional Capabilities
- Dual dashboards: Company & HR Procurement Dashboard (funnel conversion chart, interview calendar, portal copy/view buttons, KPI cards) and personalized Staff Dashboard ('My Interviews' and assigned reviews).
- Full RFx authoring supporting Item-based (multi-item purchase repeater) vs. RFX-based billing types, contract types, locations, budgets, timelines, featured flags, and dynamic Custom Questions.
- Vendor-facing public Procurement Portal customizable through System Setup (Brand Settings, About the Organization, Need Help, Proposal Tips, What Happens Next, and FAQ).
- RFx Application & Applicant management with List and Kanban stage views, ratings, Tracking IDs, and reversible Archive/Unarchive workflows.
- Structured Vendor Interview Scheduling (Scheduled, Completed, Cancelled) feeding directly into Manage Vendor On-Boardings with budget/joining duration tracking.
- One-click 'Convert to Vendor' promotion turning confirmed onboardings into official RFx Vendors populated with Vendor Code, Company Name, Contact Person, Email, and Tax Number.

### Cross-Module Ecosystem Touchpoints
`Contract` · `System Setup` · `Workflow` · `Procurement`

---

## 3. High-Level Add-On Flow

Administrators first configure System Setup taxonomies (RFx Categories, RFx Stages, Budget Types, RFx Locations, RFx Contract Types, Custom Questions) and customize the public vendor portal (Brand, Organization profile, Need Help, Proposal Tips, What Happens Next, FAQ). Buyers then create RFx opportunities specifying Item-repeater or RFX billing details, timelines, and status (Active/Inactive), publishing them to the portal. Vendors apply online (or staff add RFx Applicants/Applications manually), receiving a Tracking ID and progressing across List/Kanban stages with optional Archiving. Evaluators schedule interviews via Manage Interview Schedules and advance winning bidders into Manage Vendor On-Boardings; once onboarding status reaches Confirmed, clicking Convert to Vendor writes the formal supplier record into RFx Vendors.

```mermaid
flowchart TD
  A["Configure RFx Taxonomies, Custom Questions & Portal CMS"] --> B["Publish RFx Opportunity with Item or RFX Billing"]
  B --> C["Collect Vendor Proposals & Assign Tracking IDs"]
  C --> D["Screen Bids via List/Kanban & Archive Non-Viable Entries"]
  D --> E["Schedule & Complete Vendor Evaluation Interviews"]
  E --> F["Create Vendor On-Boarding with Joining Date & Budget"]
  F --> G{"Onboarding Confirmed?"}
  G -->|"Yes"| H["Convert to Official RFx Vendor Record"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| RFx Creation & Portal Publication | Buyer chooses Billing Type (Item repeater or RFX), selects Category/Location/Contract Type, sets Active status, and submits Manage RFx. | Validates start/end dates, binds selected custom questions and line-item repeaters, generates RFx Code, and indexes active solicitation. | RFx appears in Manage RFx table (Code, Title, Category, Location, Contract Type, End Date, Status, Featured) and goes live on the filterable vendor portal. |
| Bid Intake & Archival Management | Vendor submits proposal via portal or buyer clicks Archive/Unarchive on an application in Manage RFx Applications. | Generates Tracking ID and stores proposal uploads/ratings; Archive moves the record out of active pipeline queries without destructive deletion. | Application displays in List and Kanban views by stage; archived records transfer to Archive RFx Applications and can be restored anytime via Unarchive. |
| Vendor Interview Coordination | Procurement staff schedules an interview from Manage Interview Schedules selecting an RFx Application, Interviewer, Date, and Time. | Links applicant and internal interviewer, initializes status to Scheduled, and populates calendar feeds. | Interview renders on the Company Dashboard calendar (month/week/day) and the assigned evaluator's Staff Dashboard under 'My Interviews'. |
| Vendor Onboarding & Conversion | Procurement manager confirms a Vendor On-Boarding record and clicks Convert to Vendor in the Action column. | Verifies Confirmed onboarding status, generates a unique Vendor Code, maps contact/company/tax metadata, and persists a formal RFx Vendor entity. | Supplier appears exclusively after conversion inside the RFx Vendors directory (User, Vendor Code, Company Name, Contact Person, Email, Tax Number) and updates funnel conversion stats. |


### Documented State Transitions
- Status from the dropdown (Active or Inactive)
- status from the dropdown (Pending

---

## 5. Changelog & Version History

- **Published:** 23 July 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Procurement Add-on : Procurement Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Procurement Add-on : Procurement Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Procurement Add-on : Procurement Updated |
| `v5.1` | September 25th 2024 | Added | Add-on : Procurement Added |
| `v4.5` | August 7th 2024 | Added | Add-on : Procurement Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Side-by-Side Bid Comparison Matrix & B2B Supplier Schema Cleanup**
   Replace HR-centric applicant fields (Gender, DOB) with B2B vendor qualification attributes (DUNS/Tax ID, ISO certifications, insurance expiry, payment terms) and add a weighted multi-vendor side-by-side price/compliance comparison table per RFx.

2. **[Workflow & Automation] Sealed-Bid Vaulting, Multi-Tier PO Approvals & Reverse Auctions**
   Enforce sealed-bid encryption until the RFx closing timestamp to guarantee fair tendering, route winning RFx awards through threshold-based budget approvals, and auto-generate Purchase Orders directly from awarded Item lines.

3. **[Architecture & API] Unified Accounting/Inventory Vendor Master Sync**
   Automatically synchronize converted RFx Vendors with Accounting AP Vendor ledgers, Contract Management, and Inventory Purchase modules via shared Vendor Master IDs instead of siloing suppliers in an isolated 'RFx Vendors' table.

4. **[Security & Compliance] Conflict-of-Interest Declarations, KYB Verification & Audit Trails**
   Require evaluators to sign digital Conflict-of-Interest attestations before viewing bids, validate vendor tax/sanctions registries (KYB), and preserve immutable versioned audit logs of every bid revision and scoring decision.

5. **[Master HRMS Integration] HR Staffing Agency & Contractor Vendor Sourcing Alignment**
   Allow Master HRMS to use the RFx workflow specifically for contingent workforce staffing agencies, training vendors, and benefits brokers—linking approved vendor rate cards directly to Recruitment agencies and Contractor Payroll.
