# Courier Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Courier Management |
| **Full Marketplace Title** | Courier Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Courier Management Software for Last-Mile Delivery |
| **Slug / Product ID** | `courier-management-dash-saas-add-on` (WP ID: `9066`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #103 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 45 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 January 2024 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/courier-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/courier-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CourierManagement |
| **Captured Media Assets** | 45 Product Images · 39 Documentation Screenshots |
| **Documentation Depth** | 29 Sections · 3788 Words |

---

## 2. Core Add-On Function

The Courier Management add-on delivers an end-to-end parcel and last-mile delivery operations suite combining a branded customer-facing booking and tracking website with multi-branch backend dispatch, custom drag-and-drop tracking workflows, payment clearing, delivery agent rosters, and corporate service agreements. Customers can submit shipment requests and validate real-time delivery timelines via Tracking ID and email without agent intervention. Automated status notifications and synchronized payment clearing streamline dispatch throughput and cash collection.

### Primary Roles & Actors
- **Courier Operations Dispatcher**
- **Branch / Hub Manager**
- **Courier Delivery Agent**
- **Sender / Corporate Customer**

### Key Functional Capabilities
- Courier Dashboard presenting 6 KPI cards (Total Couriers, Paid Couriers, Pending Payments, Total Revenue, Delivered Today, Pending Deliveries), Latest 8 Couriers table, Daily Activity 7-day chart, and Payment Status distribution
- 11-section public Courier Website CMS (Brand, Banner with embedded tracking form, Partner Logos carousel, Features, About with Journey Milestones, FAQs, Testimonials, Custom Pages, Footer)
- Operational System Setup for multi-location Branches, Service Types, Package Categories, and drag-and-drop reorderable color-coded Tracking Statuses
- Public & Admin Courier intake featuring Pending Couriers approval queue, auto-generated unique Tracking IDs, dimension/weight capture, and customer self-service Tracking ID + email timeline lookup with email alerts
- Courier Payments reconciliation (Pending, Cleared/Paid, Cancelled with receipt uploads), Courier Agents directory (synced live to public Team showcase), and rich-text Corporate Service Agreements

### Cross-Module Ecosystem Touchpoints
`Account` · `Contract` · `System Setup` · `Workflow` · `Assets`

---

## 3. High-Level Add-On Flow

Courier operators configure System Setup branding and CMS pages alongside operational master data: pickup/delivery Branches, Service Types, Package Categories, and a custom drag-and-drop Tracking Status pipeline. Active Courier Agents are onboarded and assigned to branches (automatically surfacing in the public Team carousel), while recurring B2B accounts receive dated Service Agreements. Shipments enter either through the customer website (landing in Pending Couriers for admin Approve/Reject review) or via direct admin entry capturing sender, receiver, source/destination branches, and weight/height/width dimensions—auto-generating a Tracking ID set to the first workflow stage. Dispatchers progress tracking statuses (triggering customer emails and updating the public tracking bar) and record Payments with uploaded receipts whose Cleared state automatically marks the shipment paid.

```mermaid
flowchart TD
  A["Setup Website CMS, Branches, Service Types & Drag-Drop Tracking Statuses"] --> B["Onboard Branch Courier Agents & B2B Service Agreements"]
  B --> C["Customer Submits Public Request or Admin Creates Courier"]
  C --> D["Approve Pending Request & Generate Unique Tracking ID"]
  D --> E["Progress Parcel Through Custom Tracking Stages + Email Alerts"]
  E --> F["Record & Clear Payment with Receipt Upload"]
  F --> G["Customer Monitors Timeline & Dashboard Updates Daily Deliveries"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Website Pending Courier Approval | Customer submits the multi-step shipping form on the public website and Admin clicks Approve on Pending Couriers | Converts the pending request into an active courier record, generates a unique Tracking ID, and assigns the first configured Tracking Status | Moves the parcel into Couriers Management, updates Dashboard Pending Deliveries, and emails tracking credentials to the customer |
| Drag-and-Drop Tracking Status Configuration | Admin reorders color-coded Tracking Status rows in System Setup and dispatcher advances a parcel status | Persists workflow stage sequence and logs timestamped parcel progression, triggering automated customer notification emails | Updates the visual step-progress timeline displayed when the customer validates Tracking ID and email on the public portal |
| Payment Clearing Synchronization | Finance staff clicks Create on Payments Management, selects a courier, uploads receipt proof, and sets status to Cleared/Paid | Auto-fills Tracking ID, Sender Name, and courier Price, stores receipt attachment, and cascades cleared state to the parent courier record | Flips the parcel's Payment Status to Paid, updates Paid Couriers vs. Pending Payments KPIs, and refreshes dashboard payment charts |
| Agent Activation & Public Team Showcase | Operations manager registers a Courier Agent with avatar, branch assignment, and Active status | Persists agent branch linkage and evaluates active visibility flag for public storefront widgets | Publishes the agent profile card directly into the public website Team carousel while making the agent available for branch route coordination |


### Documented State Transitions
- status from your configured workflow, creating a complete courier record ready for processing

---

## 5. Changelog & Version History

- **Published:** 26 January 2024 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in Courier Management Add-on : Courier Management Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Courier management Add-on : Courier management Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Courier Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Volumetric Weight Rate-Card Calculator & Printable Waybill/Barcode Labels**
   Automatically calculate parcel shipping prices from entered weight, height, width, Service Type, and source-to-destination branch zones (rather than manual price entry) and generate thermal-ready AWB barcode shipping labels.

2. **[UX & UI] Mobile Delivery Agent Proof-of-Delivery (Signature, Photo & GPS Pin)**
   Provide a mobile-friendly agent dispatch view where assigned Courier Agents scan parcel barcodes, capture recipient e-signatures and doorstep photos, and record GPS drop-off coordinates to auto-advance status to Delivered.

3. **[Architecture & API] Cash-on-Delivery (COD) Remittance Ledger & Public Webhook Notifications**
   Add dedicated COD cash-collection tracking per delivery agent with daily hub settlement reconciliation, plus WhatsApp/SMS webhook triggers alongside email alerts on key milestone scans.

4. **[Master HRMS Integration] Link Courier Agents to Master HRMS Drivers, Shifts & Per-Drop Incentives**
   Synchronize Courier Agents with Master HRMS employee/driver profiles so driver licenses, shift attendance, fuel reimbursements, and per-package delivery bonuses flow seamlessly into payroll.
