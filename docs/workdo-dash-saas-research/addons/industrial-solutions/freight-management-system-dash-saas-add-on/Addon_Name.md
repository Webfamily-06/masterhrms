# Freight Management System — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Freight Management System |
| **Full Marketplace Title** | Freight Management System – Dash SaaS Add-On |
| **SEO Positioning Headline** | Logistics ERP Software for Freight Movement Management |
| **Slug / Product ID** | `freight-management-system-dash-saas-add-on` (WP ID: `9758`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #118 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 39 sales · 4.8/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 20 February 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/freight-management-system-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/freight-management-system-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FreightManagementSystem |
| **Captured Media Assets** | 9 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 1123 Words |

---

## 2. Core Add-On Function

The Freight Management System add-on coordinates multimodal cargo logistics—Air, Ocean, and Land—from initial customer booking requests through multi-tab shipment execution to automated freight invoicing and payment tracking. By structuring shipment operations into five specialized tabs (General/Carriage, Containers, Orders, Services, and Routes) backed by configurable pricing matrices (Weight, Volume, Service) and container UOM specs, it simplifies complex freight forwarding calculations. A copyable external booking request link enables shippers to submit cargo requests directly into the carrier's queue.

### Primary Roles & Actors
- **Freight Forwarder / Operations Planner**
- **Logistics Dispatch Coordinator**
- **Freight Billing Accountant**
- **Shipper / Freight Customer**

### Key Functional Capabilities
- Freight Dashboard displaying Copy Link for external booking requests, 4 KPI cards (Total Customers, Total Bookings, Total Shipments, Revenue/Invoices), Invoice Payment trend graph, Recent Invoices, and Recent Shipments
- System Setup governing Pricing structures (Volume Price, Weight Price, Service Price), Container inventory (Code, Number, Size/UOM, Volume, Available/Unavailable toggle), and Services (internal Cost Price vs. customer Sale Price)
- Multimodal Booking Requests (Air, Ocean, Land radio buttons) capturing loading/discharge ports, vessel details, booking date, BarCode, Tracking Number, and shipping document attachments
- Booking-to-Shipping conversion with Accept/Reject confirmation gates and a 5-tab Shipment Workspace auto-populating Container quantity/volume and computing Weight, Volume, or Service billing
- Shipment-driven Invoice Management (Nothing to invoice, Waiting for payment, Partially Paid, Paid) featuring modal Add Payment processing and clickable invoice inspection

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Sales` · `Invoice` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Freight operators configure System Setup first—defining Price matrices (Weight, Volume, Service rates), Container assets (codes, dimensions, volumes, availability toggles), and freight Services (cost vs. sale prices)—and register Freight Customers with portal accounts. Shippers or staff submit Booking Requests specifying transport mode (Air, Ocean, or Land), loading and discharge ports, vessel, barcode/tracking numbers, and customs/cargo attachments. Approved bookings convert into active Shipments managed through Accept/Reject pop-ups and a 5-tab shipping workspace where selecting a Container auto-fills quantity/volume and selecting a Pricing rule calculates Weight-, Volume-, or Service-based sale prices. Completed shipment orders automatically generate Freight Invoices tracked across Paid, Unpaid, and Partially Paid states via quick Add Payment modals.

```mermaid
flowchart TD
  A["Setup Pricing Matrices, Containers & Cost/Sale Services"] --> B["Register Freight Customers & Share Booking Request Link"]
  B --> C["Submit Multimodal Booking (Air, Ocean, or Land) + Docs"]
  C --> D["Convert Booking to Shipment & Confirm Accept/Reject"]
  D --> E["Manage 5-Tab Shipment (Containers Auto-Fill, Billing Basis, Routes)"]
  E --> F["Generate Freight Invoice from Shipment Order"]
  F --> G["Record Invoice Payments & Monitor Dashboard Payment Graph"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Shipment Acceptance Gate | Operations planner clicks Accept on a converted Shipment and confirms Yes in the confirmation pop-up | Locks shipment approval state, transitions status from Draft to Accept, and disables reversal buttons | Removes both Accept and Reject action buttons from the row and enables full 5-tab operational execution |
| Container Selection Auto-Fill | Dispatcher selects a Container from the System Setup dropdown inside the Shipment Containers/Order tab | Fetches configured container size, UOM, capacity quantity, and cubic volume metadata | Automatically populates Quantity and Volume fields and recalculates billing estimates based on selected Weight, Volume, or Service pricing |
| Shipment-Driven Invoice Creation | Freight coordinator finalizes shipment Order/Service billing lines | Aggregates container, weight/volume rate, and service sale prices into a non-manual system-generated freight invoice | Populates Manage Invoices with clickable invoice number, due amount, and synchronized shipping Invoice Status (Waiting for payment -> Partially Paid -> Paid) |
| Modal Payment Settlement | Accountant clicks Add Payment on an Unpaid or Partially Paid freight invoice and submits payment details | Applies payment amount against Due Amount, updates invoice status, and reflects cash inflow on the dashboard timeline | Updates both the Invoices table and the Dashboard Invoice Payment graph in real time |


---

## 5. Changelog & Version History

- **Published:** 20 February 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Freight Management System Add-on : Freight Management System Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Freight Management System Updated |
| `v3.6` | February 26th 2024 | Added | Add-on : Freight Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Bill of Lading (BoL) / Air Waybill (AWB) PDF Generator & Customs Milestones**
   Generate standardized printable Bill of Lading (Ocean), Air Waybill (Air), and CMR (Land) PDFs directly from the 5-tab Shipment view, and add customs clearance milestones (HS codes, Incoterms, commercial invoice, packing list).

2. **[Architecture & API] Real-Time Container Availability Locking & Multi-Leg Intermodal Tracking**
   Automatically flip a Container's status to Unavailable while assigned to an active In-Transit shipment (restoring availability upon Delivered/Complete), and support multi-leg port transshipments with carrier AIS/flight tracking API hooks.

3. **[Security & Compliance] Hazardous Goods (DG) Declarations & Immutable Invoice Audit Protection**
   Add UN hazardous-material classification flags and mandatory MSDS attachment validation on bookings, and replace hard Delete on Freight Invoices with proper credit-note reversals linked to Accounting.

4. **[Master HRMS Integration] Land Fleet Driver Dispatch & Freight Sales Margin Commission Sync**
   Link Land transport legs to Master HRMS commercial drivers (validating CDL/hazmat certifications and hours-of-service) and compute gross margin (Sale Price minus Service Cost Price) to feed Sales Agent/HRMS commissions.
