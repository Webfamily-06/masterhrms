# Garage Workshop Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Garage Workshop Management |
| **Full Marketplace Title** | Garage Workshop Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Auto Repair Shop Management Software for Garage Workflow |
| **Slug / Product ID** | `garage-workshop-management-dash-saas-add-on` (WP ID: `7973`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #125 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 36 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 January 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/garage-workshop-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/garage-workshop-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GarageManagement |
| **Captured Media Assets** | 8 Product Images · 11 Documentation Screenshots |
| **Documentation Depth** | 15 Sections · 1057 Words |

---

## 2. Core Add-On Function

The Garage Workshop Management add-on—built directly atop the required Fleet Add-On—orchestrates automotive repair bays, vehicle service intake, actionable workshop job cards, multi-item inspection billing, and spare-part warranties. It distinguishes management oversight from mechanic execution via dual Garage and Staff ('My Garage') dashboards tracking assigned services, open job cards, pending tasks, and monthly service trends. One-click Service-to-Job Card conversion ensures transparent progression from customer drop-off and motor testing through parts inspection to job completion.

### Primary Roles & Actors
- **Garage / Service Center Manager**
- **Automotive Mechanic / Technician**
- **Service Advisor**
- **Vehicle Owner / Fleet Coordinator**

### Key Functional Capabilities
- Dual Dashboards: Garage Management Dashboard (4 KPIs, monthly Services Trend chart, Recent Items & Recent Vehicles) and Staff 'My Garage' Dashboard (Assigned Services, Job Cards, Pending/Completed Tasks, My Services Trend)
- Automotive System Setup defining Vehicle Types, Vehicle Brands, Vehicle Colours, Fuel Types, and Repair Categories
- Detailed Vehicle Registration capturing Plate Number, Model/Year, Key Number, Gear Box, Engine Number, Production Date, Cost, Notes, and Vehicle Image
- Service Intake (`Free` vs. `Paid` service types, Motor Test radio toggle, Service/Return Dates, Card Number, technician assignment) featuring one-click `Convert to Job Card` action
- Job Card workspace (`Open`, `Accepted`, `Close`, `Complete` lifecycle, downloadable job sheet, repeater Inspection Product + Cost items) and Product & Service Part Warranties

### Cross-Module Ecosystem Touchpoints
`Inventory` · `System Setup`

---

## 3. High-Level Add-On Flow

After activating the prerequisite Fleet Add-On, garage admins populate System Setup taxonomies (Vehicle Types, Brands, Colours, Fuel Types, Repair Categories) and register incoming customer or fleet Vehicles with mechanical identifiers (Key Number, Gear Box, Engine Number, Plate Number). Service advisors log a Service record assigning a mechanic, Repair Category, Service Charge, Free/Paid type, and Motor Test flag, then click `Convert to Job Card` to spawn an active Job Card in `Open` status. Assigned mechanics view their queue on the My Garage Staff Dashboard, add itemized Inspection parts and costs using repeater rows inside the Job Card view, progress status through `Open -> Accepted -> Close -> Complete`, download final job sheets, and record post-repair part Warranties linked to Product & Service inventory.

```mermaid
flowchart TD
  A["Activate Fleet Prerequisite & Setup Brands, Colours & Repair Categories"] --> B["Register Vehicle Specs (Plate, Engine, Gear Box, Key No)"]
  B --> C["Create Service Record (Free/Paid, Motor Test, Assign Mechanic)"]
  C --> D["Convert Service to Open Job Card"]
  D --> E["Add Repeater Inspection Products & Repair Costs"]
  E --> F["Progress Job Card (Accepted to Close to Complete) & Download"]
  F --> G["Issue Spare-Part Warranty & Track Staff Dashboard Trends"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Service-to-Job Card Conversion | Service advisor clicks the default Convert to Job Card action button on a registered Service row | Clones vehicle, repair category, assigned mechanic, and service card metadata into a new Job Card record initialized to Open status | Generates a Job Card Number linked to the Service Card Number and surfaces the assignment immediately on the technician's My Garage Staff Dashboard |
| Job Card Inspection Itemization | Mechanic opens Job Card View, clicks Create under Inspection, and adds multiple Product and Cost repeater rows | Aggregates added inspection part costs alongside base service charges under the active Job Card | Displays the itemized parts inspection breakdown inside the downloadable Job Card view |
| Job Card Lifecycle Progression | Technician or manager updates the Job Card status dropdown across Open, Accepted, Close, and Complete | Persists status change and recalculates Pending Tasks vs. Completed Tasks counters for both company and assigned staff | Updates Staff Dashboard KPI cards and Services Trend charts in real time and enables final Job Card download |
| Part Warranty Binding | Advisor creates a Warranty record selecting a Part from Product & Service with Warranty Start, End, and Terms | Stores warranty validity dates linked to the installed spare part item | Lists active warranty coverage in Warranty Management with View, Edit, and Delete controls |


---

## 5. Changelog & Version History

- **Published:** 04 January 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Garage Workshop Management Add-on : Garage Workshop Management Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Garage Workshop Management Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Garage/Workshop Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Customer Digital Estimate Approval & Automated Invoice Conversion on Job Card Complete**
   Send itemized Inspection Product + Cost estimates to vehicle owners for digital sign-off before work starts, and automatically convert a Completed Job Card into a payable customer Invoice with multi-warehouse part stock deduction.

2. **[Architecture & API] Deduplicate Fleet Vehicle/Fuel Master Data & Link Warranties to Specific Job Cards/VINs**
   Eliminate redundant Vehicle Type/Fuel Type/Vehicle creation between Fleet and Garage by directly referencing Fleet vehicle records via VIN/Plate, and bind Part Warranties to the exact Vehicle and Job Card Number.

3. **[UX & UI] Service Bay Capacity Board, VIN Decoder & Vehicle Intake Damage Diagram**
   Provide a visual bay-scheduling board for mechanics, VIN barcode lookup auto-filling Make/Model/Year, and an interactive car-body sketch to mark pre-existing scratches/dents upon drop-off.

4. **[Master HRMS Integration] Mechanic Flat-Rate Labor Hours, Certification Levels & Productivity Payroll**
   Link Assign To technicians directly to Master HRMS employee accounts to track booked flat-rate hours versus clock-in hours, verify ASE/EV-safety certifications, and automate mechanic productivity bonuses.
