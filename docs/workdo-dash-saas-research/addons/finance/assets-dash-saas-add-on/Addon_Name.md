# Assets — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Assets |
| **Full Marketplace Title** | Assets – Dash SaaS Add-On |
| **SEO Positioning Headline** | Fixed Asset Management Software for Company Equipment |
| **Slug / Product ID** | `assets-dash-saas-add-on` (WP ID: `2924`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #13 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 205 sales · 4.8/5 (14 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/assets-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/assets-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Assets |
| **Captured Media Assets** | 6 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 1543 Words |

---

## 2. Core Add-On Function

The Assets Add-On provides fixed asset register and lifecycle control across WorkDo Dash SaaS, managing company equipment from acquisition and hierarchical site placement through employee assignment, preventive/corrective maintenance, and multi-method accounting depreciation. It establishes physical custody accountability, warranty oversight, and real-time net book value visibility across multi-location organizations.

### Primary Roles & Actors
- **IT & Fixed Asset Manager**
- **Finance & Fixed Asset Accountant**
- **Facilities & Maintenance Supervisor**
- **HR Onboarding/Offboarding Coordinator**
- **Assigned Staff Employee**

### Key Functional Capabilities
- Hierarchical location taxonomy supporting nested Building, Warehouse, Site, Floor, and Room records with full address, site contact, and active status toggles
- Fixed asset registration capturing serial codes, images, purchase/supported dates, warranty periods, and automated Purchase Cost calculation (Quantity x Unit Price) with inline on-the-fly Category and Location creation
- One-time employee asset assignment controls preventing duplicate concurrent custody, tracking condition grades (Excellent, Good, Fair, Poor), expected return dates, and KPI cards for Active, Returned, and Overdue assignments
- Maintenance scheduling covering Preventive, Corrective, and Emergency work orders with Low-to-Critical priority, technician assignment, cost logging, completion tracking, and next-maintenance date planning
- Automated depreciation engine supporting Straight Line, Declining Balance, and Sum of Years methods with useful life, salvage value, annual/accumulated depreciation, and live book value computation
- Depreciation analytics dashboard with 5 executive KPI cards, a monthly Annual vs Accumulated Depreciation Trend chart, and an Assets by Status donut breakdown

### Cross-Module Ecosystem Touchpoints
`Inventory` · `Assets`

---

## 3. High-Level Add-On Flow

Setup begins by configuring Asset Categories and hierarchical Locations (nesting Rooms/Floors under Buildings/Sites with contact metadata). Asset managers then register equipment in Manage Assets—entering serial codes, quantities, unit prices (auto-calculating total Purchase Cost), warranty dates, and photos—or create missing categories/locations inline. During active service life, coordinators allocate available units in Manage Assignments (capturing assignment condition and expected return dates while blocking duplicate assignments), log Preventive, Corrective, or Emergency repairs with technician costs in Manage Maintenance, and attach depreciation schedules (Straight Line, Declining Balance, or Sum of Years) in Manage Depreciation. The system continuously updates book values, flags overdue returns, and populates five depreciation KPI cards plus trend and status visualizations for financial audits.

```mermaid
flowchart TD
  A["Setup Categories and Hierarchical Locations"] --> B["Register Asset with Serial, Warranty and Cost"]
  B --> C["Assign Asset to Employee with Condition Grade"]
  C --> D["Monitor Active and Overdue Return Status"]
  B --> E["Schedule Preventive or Corrective Maintenance"]
  E --> F["Track Technician Cost and Next Service Date"]
  B --> G["Configure Straight Line or Declining Depreciation"]
  G --> H["Compute Live Book Value and Trend Charts"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Asset Cost Calculation | User enters Quantity and Unit Price in Create Asset form | Multiplies Quantity by Unit Price client- and server-side while validating unique Serial Code | Automatically populates Purchase Cost and saves the asset with visual thumbnail and location binding |
| Assignment Custody Validation | Coordinator assigns an asset to a staff user with Condition and Expected Return Date | Verifies asset availability to block duplicate concurrent assignment and records custody state | Creates an Active Assignment, updates the 4 top KPI cards (Total, Active, Returned, Overdue), and monitors return deadline |
| Maintenance Lifecycle Transition | Technician updates a maintenance record from Scheduled to In Progress and Completed with Cost and Completed Date | Logs cumulative maintenance expenditure against the asset and optionally queues the Next Maintenance Date | Updates work order status badge and preserves full maintenance cost history in asset detail view |
| Depreciation Schedule & Book Value Computation | Accountant attaches a Depreciation rule (Straight Line, Declining Balance, or Sum of Years) with useful life and salvage value | Computes annual depreciation, accumulated depreciation to date, and remaining net book value | Updates the 5 summary cards (Total Assets, Current Book Value, Annual Depreciation, Avg Useful Life, Fully Depreciated), Depreciation Trend chart, and Assets by Status donut |
| Inline Master Data Creation | User clicks Create category, Create location, or Create asset link inside dependent forms | Opens quick-create flow without abandoning the parent asset, assignment, or maintenance form | Persists the new reference record and immediately makes it selectable in the active dropdown |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Assets Add-on : Assets Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Assets Add-on : Assets Updated |
| `v5.6` | December 23rd 2024 | Updated | Add-on : Assets Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : Assets Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Automated Monthly Depreciation Journal Posting to Double Entry**
   Connect the Depreciation engine directly to Double Entry / Accounting so monthly depreciation expense and accumulated depreciation journal entries post automatically by asset category instead of remaining isolated in the Assets sub-ledger.

2. **[UX & UI] QR/Barcode Asset Tag Printing and Mobile Audit Scanning**
   Generate printable QR/barcode labels from Serial Codes and provide a mobile physical-audit scanner to verify floor/room custody, update asset condition photos, and flag missing equipment during annual stocktakes.

3. **[Workflow & Automation] Warranty Expiry, Overdue Return, and Preventive Service Alerts**
   Add automated notifications ahead of warranty expiration, upcoming preventive maintenance dates, and overdue employee returns, plus an explicit disposal/write-off workflow calculating gain or loss on disposal.

4. **[Security & Compliance] Employee Digital Custody Handover Acknowledgement**
   Require employees to digitally sign asset receipt and return condition checklists (with photo evidence for Poor/Damaged returns) to create defensible custody audit trails for high-value laptops and machinery.

5. **[Master HRMS Integration] Automated Offboarding Clearance and Onboarding Kit Provisioning**
   Tie Assets Assignments directly into Master HRMS onboarding and separation workflows so terminating an employee automatically flags unreturned equipment as a blocking clearance gate before final payroll settlement.
