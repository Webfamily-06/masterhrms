# Fix Equipment — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Fix Equipment |
| **Full Marketplace Title** | Fix Equipment – Dash SaaS Add-On |
| **SEO Positioning Headline** | Equipment Fault Reporting System for Maintenance Requests |
| **Slug / Product ID** | `fix-equipment-dash-saas-add-on` (WP ID: `4630`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #63 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 83 sales · 4.5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/fix-equipment-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/fix-equipment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FixEquipment |
| **Captured Media Assets** | 17 Product Images · 15 Documentation Screenshots |
| **Documentation Depth** | 18 Sections · 1542 Words |

---

## 2. Core Add-On Function

The Fix Equipment add-on is a fixed-asset and IT/industrial equipment register that tracks hardware throughout its ownership lifecycle—from procurement and location allocation to licenses, accessories, consumables, components, predefined deployment kits, maintenance costs, and formal audits. It bridges asset custodianship with depreciation rules and vendor relationships so organizations eliminate ghost assets, expired software/regulatory licenses, and unbudgeted repair spend. Custom status color codes and categorized asset hierarchies standardize tracking across multi-branch enterprises.

### Primary Roles & Actors
- **Fixed Asset Manager**
- **IT & Equipment Administrator**
- **Internal Auditor**
- **Procurement / Vendor Coordinator**

### Key Functional Capabilities
- Fix Equipment Dashboard featuring total counters, interactive color-coded Maintenance Calendar, custom-colored Asset Status Distribution pie chart, Recent Assets/Maintenance feeds, and Quick Actions
- 5-pillar System Setup defining Locations (with attachments), Depreciation rates, Manufacturers, typed Categories (Asset, Accessories, Licenses, Components, Consumables), and color-coded Statuses
- Comprehensive Fixed Asset register capturing model, serial number, image, purchase date/price, location, vendor-role supplier, manufacturer, category, and status with list/grid view toggles
- Child lifecycle modules for Licenses (with expiry dates), Accessories, Consumables, Components, and Pre-Defined Kits bundling assets and components for rapid deployment
- Maintenance expense logging per asset and Multi-Asset Audit sessions displaying live quantity/type inspection tables with status filtering

### Cross-Module Ecosystem Touchpoints
`Inventory` · `System Setup` · `Workflow` · `Assets`

---

## 3. High-Level Add-On Flow

Implementation starts in System Setup by establishing Locations, Depreciation percentages, Manufacturers, five-type Categories, and color-coded Statuses. Asset administrators then register core Equipment items (binding model, serial number, vendor-role supplier, purchase price, location, and photo) and attach subordinate Licenses (with expiration dates), Accessories, Consumables, Components, or reusable Pre-Defined Kits. Throughout active service, technicians record scheduled or reactive Maintenance entries with cost and date—appearing on the dashboard calendar—while auditors conduct periodic Multi-Asset Audits by selecting target assets, reviewing auto-populated item/quantity grids, and updating audit verification statuses.

```mermaid
flowchart TD
  A["Setup Locations, Depreciation, Manufacturers, Categories & Statuses"] --> B["Register Fixed Assets with Serial, Vendor & Purchase Cost"]
  B --> C["Attach Licenses, Accessories, Consumables & Components"]
  C --> D["Bundle Standardized Pre-Defined Kits"]
  B --> E["Schedule & Log Maintenance Events & Costs"]
  B --> F["Execute Multi-Asset Condition Audits"]
  E --> G["Monitor Status Distribution Pie Chart & Maintenance Calendar"]
  F --> G
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| System Setup Foundation | Admin creates a Category with Category Type (Asset, Accessories, Licenses, Components, Consumables) and defines custom Status colors | Partitions taxonomy records by domain type and registers hex color metadata for visual status rendering | Populates type-filtered Category dropdowns in each corresponding child module and updates color segments on the Asset Status Distribution pie chart |
| Asset & Supplier Registration | User submits a new Asset form selecting a Vendor-role supplier, Location, Manufacturer, Category, and Purchase Price | Stores the asset record with uploaded image and links foreign keys to vendor, location, and status tables | Displays the asset thumbnail and metadata in both List/Grid views and appends it to the Dashboard Recent Assets widget |
| Multi-Asset Audit Preparation | Auditor clicks Create on Audit Management and selects multiple Assets from the multi-select dropdown | Dynamically resolves metadata for every selected asset ID and compiles an inspection manifest | Renders an inline data table listing the type, title, and quantity of each selected asset prior to saving the dated audit record |
| Maintenance Cost Logging | Technician records a Maintenance entry specifying Maintenance Type, Asset, Price, Date, and Description | Persists the service cost against the target asset and schedules/plots the event date | Adds a color-coded marker on the Dashboard Maintenance Calendar and updates the Recent Maintenance feed |


### Documented State Transitions
- status from the dropdown (comes from the system-setup status section) using the filter, and choose location from
- Status from the dropdown (comes from the system setup status Section)

---

## 5. Changelog & Version History

- **Published:** 17 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Fix Equipment Add-on : Fix Equipment Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Fix Equipment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Depreciation Book Calculations & License Expiry Alerts**
   Actively calculate monthly Straight-Line or Declining-Balance net book value using the configured Depreciation Rates (posting journal entries to Accounting) and send automated 60/30/7-day renewal notifications before License Expire Dates.

2. **[Master HRMS Integration] Employee Asset Custody Check-Out & Offboarding Clearance Gate**
   Bind Fix Equipment assets, kits, and licenses directly to Master HRMS employees (recording signed handover receipts) and block final payroll settlement during HR offboarding until all assigned hardware is returned or audited.

3. **[UX & UI] QR/Barcode Asset Tag Printing & Mobile Audit Scanning**
   Generate printable QR/asset-tag stickers per serial number so auditors can scan physical rooms via mobile camera during Multi-Asset Audits to automatically flag missing, damaged, or relocated equipment.

4. **[Architecture & API] Unify Maintenance Type Taxonomy & Consumable Stock Thresholds**
   Replace free-text Maintenance Type entry with structured configurable types (Preventive, Corrective, Calibration) and enforce automatic reorder alerts when Consumable quantities fall below par levels.
