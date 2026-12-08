# Car Dealership — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Car Dealership |
| **Full Marketplace Title** | Car Dealership – Dash SaaS Add-On |
| **SEO Positioning Headline** | Automotive ERP Software for Vehicle Dealership Sales |
| **Slug / Product ID** | `car-dealership-dash-saas-add-on` (WP ID: `9757`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #142 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 28 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 20 February 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/car-dealership-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/car-dealership-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CarDealership |
| **Captured Media Assets** | 8 Product Images · 12 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 1969 Words |

---

## 2. Core Add-On Function

The Car Dealership add-on streamlines automotive retail showrooms across vehicle inventory management, prospective buyer lead pipelines, test-drive scheduling, financing partner catalogs, after-sales servicing, warranties, and vehicle insurance policies. A structured 3-step car listing wizard bridges core Warehouse inventory pricing with dealership-specific Brands and Models configured in System Setup. By unifying showroom sales leads (`New` to `Converted`) with test drives and post-sale service/insurance renewal dates, it helps dealerships maximize conversion and retain after-sales workshop revenue.

### Primary Roles & Actors
- **Dealership Sales Manager**
- **Showroom Salesperson**
- **Finance & Insurance (F&I) Manager**
- **After-Sales Service Advisor**

### Key Functional Capabilities
- Car Dealership Dashboard displaying sales and lead KPI summary cards, Lead Status distribution chart, and Recent Leads follow-up feed
- Dealership System Setup managing Car Brands, dependent Car Models (linked to Brands), Finance Partners (Name, Interest Rate, Contact Details), Service Types, color-coded categories, and tax rates
- 3-step Manage Car Items wizard capturing Basic Info/SKU -> Purchase Price, Sale Price, Quantity & Warehouse stock -> Brand, Model, image, and vehicle specs
- Showroom Lead Management (Customer User, Interested Car, Lead Source, Assigned Salesperson from Staff Users, Priority High/Medium/Low, Next Follow-up Date, Status) paired with Manage Test Drives (Scheduled Date, Time, Status)
- After-Sales & F&I Suite covering Manage Service (Service Date, Type, Cost, Status), Manage Warranties (Type & Period), and Manage Insurances (Company, Policy Number, Premium, Coverage Type: Comprehensive / Third-Party Liability / Collision / Personal Accident, Renewal Date)

### Cross-Module Ecosystem Touchpoints
`Sales` · `Inventory` · `System Setup` · `Procurement` · `Lead`

---

## 3. High-Level Add-On Flow

Dealership administrators configure System Setup with Brands, Brand-linked Models, Finance Partners (with interest rates), Service Types, tax rates, and color-coded categories. Inventory managers stock showroom vehicles through the 3-step Manage Car Items wizard—linking SKU, Purchase/Sale prices, multi-warehouse stock quantity, and Brand/Model taxonomy. As prospects inquire, sales reps log Manage Leads (capturing Lead Source, interested vehicle, priority, assigned Staff salesperson, and Next Follow-up Date) and schedule Manage Test Drives, monitoring conversion funnels on the Dealership Dashboard. Post-sale and F&I teams attach financing partner options, issue Manage Warranties, bind Manage Insurances across four statutory coverage types with Renewal Dates, and record ongoing after-sales Manage Service jobs with repair costs.

```mermaid
flowchart TD
  A["Setup Brands, Models, Finance Partners & Service Types"] --> B["Stock Showroom Cars via 3-Step Warehouse & Pricing Wizard"]
  B --> C["Capture Buyer Leads (Source, Salesperson, Priority & Follow-Up)"]
  C --> D["Schedule & Complete Customer Test Drives"]
  D --> E["Convert Lead & Arrange Finance Partner, Warranty & Insurance"]
  E --> F["Track After-Sales Car Services, Costs & Insurance Renewals"]
  C --> G["Monitor Lead Status Chart & Recent Leads on Dashboard"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| 3-Step Car Inventory Stocking | Inventory manager completes Basic/SKU, Pricing/Warehouse, and Brand/Model wizard steps on Manage Car Items | Links System Setup Brand/Model hierarchy with core Warehouse stock quantity, Purchase Price, Sale Price, and assigned tax rates | Displays the car with thumbnail, SKU, Sale Price, and Category in the Car Items list and populates Car dropdowns across Leads, Test Drives, Services, Warranties, and Insurances |
| Salesperson Lead Assignment & Follow-Up Tracking | Manager creates a Lead assigning a Staff User salesperson, Interested Car, Priority (High/Medium/Low), and Next Follow-up Date | Binds prospect user, vehicle interest, lead source, and salesperson accountability into the dealership pipeline | Updates the Dashboard Lead Status distribution chart and surfaces the prospect inside Recent Leads for timely follow-up |
| Test Drive Scheduling | Salesperson creates a Test Drive picking a Car Item, Scheduled Date, Scheduled Time, and Status | Records scheduled showroom demonstration slot against the target car item | Lists pending and completed test drives in Manage Test Drives with search and filter controls |
| After-Sales Service, Warranty & Insurance Binding | F&I or Service Advisor logs a Service cost, Warranty Period, or Insurance policy (Comprehensive/Third-Party/Collision/Personal Accident + Renewal Date) | Associates post-sale coverage terms, policy numbers, renewal dates, or workshop costs with the specific Car Item | Maintains searchable, filterable after-sales records protecting coverage continuity and vehicle service history |


---

## 5. Changelog & Version History

- **Published:** 20 February 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.4` | June 11th 2025 | Updated | Add-on : Car Dealership Updated |
| `v3.6` | February 26th 2024 | Added | Add-on : Car Dealership Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Implement Dedicated Deal/Loan Financing Calculator & Automated Trade-In Valuation**
   Replace the placeholder/duplicated Manage Finances flow with a true vehicle financing workbench linking System Setup Finance Partners' Interest Rates to down payments, EMI loan schedules, trade-in vehicle equity deductions, and automated Sales Invoice generation with stock deduction.

2. **[Security & Compliance] Driver's License Verification & Conflict-Free Test-Drive Time-Slot Locking**
   Require uploaded driver's license capture and digital liability waiver sign-off before confirming a Test Drive, and prevent double-booking the same demo VIN/SKU in overlapping Scheduled Date/Time slots.

3. **[UX & UI] VIN-Level Vehicle Unit Tracking, Public Showroom Catalog & v8.x RTL Upgrade**
   Track individual vehicles by unique VIN/Chassis Number (instead of generic SKU stock quantities) with multi-photo galleries and a public inventory website, while upgrading the module to the latest v8.x responsive/RTL baseline.

4. **[Master HRMS Integration] Salesperson Front-End/F&I Gross Commission Sync & Service Tech Rostering**
   Connect Assigned Salespersons to Master HRMS employee profiles so vehicle front-end gross margin (Sale Price minus Purchase Price) plus F&I Insurance/Warranty penetration automatically calculate dealership sales commissions for payroll.
