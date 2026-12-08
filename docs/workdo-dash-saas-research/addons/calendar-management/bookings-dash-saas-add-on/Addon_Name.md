# Bookings — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Bookings |
| **Full Marketplace Title** | Bookings – Dash SaaS Add-On |
| **SEO Positioning Headline** | Online Booking System Software for Resource Reservations |
| **Slug / Product ID** | `bookings-dash-saas-add-on` (WP ID: `14292`) |
| **Primary Category** | Calendar Management (`calendar-management`) |
| **All Categories** | Calendar Management |
| **Catalog Popularity Rank** | #82 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 61 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 14 June 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/bookings-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/bookings-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Bookings |
| **Captured Media Assets** | 8 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 20 Sections · 2514 Words |

---

## 2. Core Add-On Function

Delivers a full-featured service-business reservation storefront and back-office operations platform within WorkDo Dash SaaS—substantially broader than the lighter Appointment add-on. It bundles a multi-page white-label booking website CMS (hero banner, About/Mission/Team, map & hours, custom pages, social links, customer reviews), a 4-step SKU/tax/slot service catalog and package builder, HRM-linked staff specialization mapping, Calendar and drag-and-drop Kanban appointment pipelines, and unified Online/Offline payment reconciliation.

### Primary Roles & Actors
- **Service Business Owner / Storefront Admin**
- **Booking Operations Manager**
- **Assigned Service Staff (HRM / User Directory)**
- **Finance / Payment Reconciliation Clerk**
- **Public Booking Customer**

### Key Functional Capabilities
- Complete storefront website CMS in System Setup: Brand Setting (header/footer logos, favicon, admin welcome card), Banner Section with live preview, Appointment Section ('Why Book With Us?' checklist), Contact Section (phone/email/address, map iframe, Mon–Sun business hours), About/Mission/Team builder, Custom Pages (slug + Show in Header toggle), Social Links, Extra Services add-ons, inbound Contacts, and public customer Reviews
- 4-step Manage Items wizard (Step 1: Name, auto-generated SKU, Tax, Category; Step 2: Sale/Purchase Price, Unit; Step 3: Product & Additional Images; Step 4: Duration & Total Slots) plus Manage Packages bundling items, Extra Services, delivery time, and auto-applied taxes
- HRM-integrated Manage Staff registry mapping User Management staff members to specific service items based on expertise, paired with auto-populating Manage Customer database
- Multi-view booking control on Manage Appointments featuring Daily/Monthly/Yearly Calendar views, drag-and-drop Kanban board with status counters, searchable/filterable table (Status & Payment Status), and manual booking creation
- Dual payment processing on Manage Payments supporting frontend Online Payment gateway records (auto-linked via Reference & Appointment Number) and manual Offline Payment recording (Payment Date, Bank Account selection) with Pending -> 'Mark As Cleared' or 'Reject' reconciliation actions
- Real-time Booking Dashboard analytics tracking pending, cancelled, and completed bookings, weekly trend charts, and instant booking link sharing

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup where admins configure the public storefront CMS (Brand & Welcome Card, Banner, 'Why Book With Us?' features, Contact info + Map iframe + Mon–Sun hours, About/Mission/Team, Custom Pages, Social Links) and define toggleable Extra Services add-ons. Next, admins populate the service catalog via the 4-step Manage Items wizard (SKU, pricing, taxes, images, duration, slot capacity), bundle offerings in Manage Packages, and assign qualified User Management employees to services in Manage Staff. During core operations, customers browse the public storefront, select a service/package, optional Extra Services, date/slot, enter contact details (which automatically creates a Manage Customer entry), and check out via Online Payment or Offline Payment—or staff create bookings manually in Manage Appointments. Operations teams manage bookings across Calendar views, drag-and-drop Kanban stages, and tabular lists, while Finance clerks inspect Manage Payments to record offline bank receipts or click 'Mark As Cleared' / 'Reject' on pending transactions. Post-service customers submit inbound Contact inquiries and service Reviews visible back in System Setup.

```mermaid
flowchart TD
  A["Configure Storefront CMS, Hours & Extra Services"] --> B["Build Items 4-Step Wizard, Packages & Staff Mapping"]
  B --> C["Customer Books Online & Auto-Creates Customer Record"]
  C --> D{"Online or Offline Payment?"}
  D -->|"Online"| E["Auto-Log Gateway Payment in Manage Payments"]
  D -->|"Offline"| F["Record Bank Receipt & Mark Cleared or Reject"]
  E --> G["Manage Delivery via Calendar & Drag-and-Drop Kanban"]
  F --> G
  G --> H["Complete Booking & Capture Customer Review"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| 4-Step Service Item Wizard | Admin clicks Create in Manage Items, generates a SKU, configures taxes/prices/units, uploads images, sets Duration and Total Slots, and clicks Create | Validates per-step inputs (SKU uniqueness, numeric pricing, image files, positive slot capacity) and creates the schedulable service entity | Publishes the service item for Manage Packages selection, Manage Staff assignment, and live frontend slot calculation |
| Frontend Customer Booking & Auto-CRM Capture | Customer selects an Item/Package, optional Extra Services, date/time slot, enters Name/Email/Mobile, and confirms booking online | Upserts customer record in Manage Customer, deducts slot availability, generates Appointment Number, calculates item + extra service + tax total, and creates linked payment entry if Online Payment selected | Displays booking confirmation to the customer and populates new rows in Manage Appointments (and Manage Payments for online checkout) |
| Kanban Stage Drag-and-Drop | Operations manager drags an appointment card across columns on the Bookings Kanban board | Updates appointment workflow status (e.g., Pending -> Confirmed -> Completed) and recalculates status counters and dashboard weekly trend metrics | Snaps card into the new stage column, updates column counters, and reflects the status across Calendar and Table views |
| Offline Bank Payment Recording & Clearance | Finance clerk clicks Payment on an Offline appointment (selecting Payment Date and Bank Account) or clicks 'Mark As Cleared' / 'Reject' on a Pending row in Manage Payments | Validates bank account binding and payment amount, transitions payment status from Pending to Cleared or Rejected, and syncs Payment Status on the parent appointment | Updates payment badges in both Manage Payments and Manage Appointments and removes Pending-only clearance buttons once finalized |
| Storefront Review & Inquiry Ingestion | Customer submits a service rating/review or Contact Us inquiry on the public booking site | Persists read-only customer-generated entry linked to the rated Service or inquiry subject | Automatically populates the Reviews table (Name, Email, Service, Rating) or Contacts table inside System Setup for admin review |


---

## 5. Changelog & Version History

- **Published:** 14 June 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Bookings Add-on : Bookings Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Bookings Add-on : Bookings Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Bookings Updated |
| `v4.3` | June 19th 2024 | Added | Add-on : Bookings Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Enforce Atomic Slot Locking (Optimistic/Redis Locks) and Accounting Ledger Posting**
   High-concurrency storefront bookings against `Total Slots` risk double-booking without atomic reservation holds during online payment checkout, and Manage Payments selects a Bank Account without documented automatic Journal Entry / Sales Invoice posting to Accounting. Add short-lived slot reservation locks during checkout and emit Accounting invoice/receipt entries upon payment clearance.

2. **[Workflow & Automation] Add Staff Shift/Leave Conflict Checks, No-Show Deposits, and Automated Review Requests**
   Manage Staff maps employees to service items, yet does not cross-check HRM approved leave or Rotas shifts before offering slots online. Integrate live HRM/Rotas staff availability into storefront slot generation, support partial deposits/cancellation fees, and auto-send review links after an appointment moves to Completed.

3. **[Security & Compliance] Sanitize Embedded Map Iframes and Moderate Customer Reviews Before Public Display**
   Accepting raw Map Iframe embed HTML in Contact Section creates an XSS/clickjacking vector if compromised, and unmoderated public reviews invite spam. Validate map embeds against an allowlisted provider URL pattern (e.g., Google Maps/OpenStreetMap coordinates) and add an explicit Approved/Hidden moderation toggle on the Reviews table.

4. **[Master HRMS Integration] Repurpose Resource-Slot & Staff-Allocation Engine for Internal Room, Asset & HR Service Desk Reservations**
   In Master HRMS, the Bookings multi-resource slot model (Items with Total Slots, Extra Services, Staff Assignment, Kanban fulfillment) can directly power internal meeting room/hot-desk reservations, company vehicle bookings, and employee wellness/medical clinic scheduling with payroll/benefit-credit integration instead of external checkout.
