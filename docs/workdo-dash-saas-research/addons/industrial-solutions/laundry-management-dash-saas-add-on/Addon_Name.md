# Laundry Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Laundry Management |
| **Full Marketplace Title** | Laundry Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Laundry Management Software for Dry Cleaning Businesses |
| **Slug / Product ID** | `laundry-management-dash-saas-add-on` (WP ID: `9423`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #161 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 23 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 February 2024 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/laundry-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/laundry-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LaundryManagement |
| **Captured Media Assets** | 11 Product Images · 35 Documentation Screenshots |
| **Documentation Depth** | 32 Sections · 3599 Words |

---

## 2. Core Add-On Function

The Laundry Management Add-On delivers an integrated storefront, order fulfillment, equipment maintenance, and financial operations suite for dry cleaners, commercial laundromats, and pickup-and-delivery wash services. Customers book multi-service laundry pickups online with location-based pricing via a QR-enabled custom website, while administrators approve requests, auto-generate invoices, collect Stripe/PayPal/manual payments, log operational expenses, and monitor washer/dryer maintenance schedules. It unifies customer engagement (reviews, blogs, FAQs, Visit Us inquiries) with daily shop-floor control.

### Primary Roles & Actors
- **Laundry Shop Owner / Admin**
- **Pickup & Delivery Driver / Assigned Staff**
- **Front-Desk Cashier / Billing Clerk**
- **Equipment Maintenance Technician**
- **Online Laundry Customer**

### Key Functional Capabilities
- Dashboard Hub with copyable booking URL, instant QR code generator, weekly requested-trend chart, Recent Requests table, and Recent Payments monitor
- Full Customer-Facing Website CMS under System Setup covering Brand, Promotional Banners, About Us with Milestones, Section Titles, How It Works, FAQs, Testimonials, Business Hours, Custom Pages, Reviews, Contacts, and Visit Us capture
- Service & Location Pricing Masters combining per-service item costs with branch/zone pickup surcharges automatically totaled during checkout
- Laundry Request Workflow supporting public and manual order entry (garment count, pickup/delivery dates, instructions) with Approve/Reject gating and automatic staff notifications
- Automated Invoice & Multi-Gateway Payment Tracking spawning invoices upon request acceptance with Stripe, PayPal, and manual payment updates
- Machine/Equipment Registry & Operational Expense Tracking monitoring machine types, locations, last maintenance dates, statuses, and categorized shop expenses

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `Invoice` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup by branding the storefront (Brand Settings, Banners, About Us milestones, How It Works, FAQs, Testimonials, Contact/Business Hours, Custom Pages) and establishing operational masters for Services (image, description, cost, processing time), Locations (branch/zone pickup surcharge), and Expense Types (utilities, supplies, maintenance, salaries), plus registering washing/drying equipment. Core operations start when customers scan the QR code or visit the storefront to submit a Laundry Request with services, cloth counts, pickup location, and delivery window (or staff enter walk-in orders). When an admin approves a request, its status transitions to Accepted, notifying the assigned staff member and automatically generating an invoice payable via Stripe, PayPal, or cash. Ongoing shop control tracks machine maintenance dates, logs categorized operating expenses, and moderates frontend reviews, contact inquiries, and Visit Us email leads.

```mermaid
flowchart TD
  A["Configure Storefront CMS, Services & Zone Surcharges"] --> B["Customer Books Pickup via Web / QR Code"]
  B --> C{"Admin Reviews Laundry Request"}
  C -->|"Approved"| D["Notify Assigned Staff & Auto-Generate Invoice"]
  C -->|"Rejected"| E["Close Request & Notify Customer"]
  D --> F["Collect Payment (Stripe, PayPal or Manual)"]
  D --> G["Process Cleaning & Track Machine Maintenance"]
  F --> H["Update Dashboard Payments & Log Shop Expenses"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Service & Location Pricing Calculation | Customer selects multiple laundry services, cloth quantities, and a pickup Location on the booking form | Sums configured per-service costs and automatically adds the selected Location's additional pickup surcharge | Displays itemized total amount on the booking summary and persists a numbered Request entry in Laundry Requests |
| Request Approval & Automated Billing | Admin clicks Approve on a pending laundry service request | Transitions request status to Accepted, dispatches notification to the assigned staff member, and triggers automatic invoice creation | Shows Accepted status badge, creates a corresponding Pending invoice record with pickup/delivery schedule, and updates Recent Requests |
| Payment Settlement | Customer completes Stripe/PayPal checkout or cashier applies manual payment update on an invoice | Records payment amount, payment method, payment date, and flips invoice payment status from Pending to Paid | Appends transaction to Payment records and Dashboard Recent Payments while enabling Pending/Paid invoice filtering |
| Equipment & Expense Administration | Admin logs a washing machine's Last Maintenance Date/Status or records an operational expense under an Expense Type | Persists machine status/location metadata or categorized expense amount and date in operational ledger | Updates Machine Tracking and Expense Management tables for preventative servicing and cost-control visibility |
| Customer Feedback & Inquiry Capture | Visitor submits a service star review, Contact Us message, or Visit Us email on the public site | Captures structured payload (1-5 star rating, message, service name, or email) into backend moderation tables | Lists entries in Review, Contacts, and Manage Visit Us tables where admins can inspect inquiries or delete spam |


### Documented State Transitions
- status changes to “Accepted” and the assigned staff member receives a notification

---

## 5. Changelog & Version History

- **Published:** 09 February 2024 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.5` | July 14th 2025 | Updated | Add-on : Laundry Management Updated |
| `v3.5` | February 16th 2024 | Added | Add-on : Laundry Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Granular Garment-Tagging & Multi-Stage Wash Pipeline**
   Requests currently jump from Pending to Accepted without tracking physical garment processing stages. Add barcode/QR garment bag tags and a granular status pipeline (Picked Up -> Tagging/Stain Inspection -> Washing/Dry Cleaning -> Ironing -> Quality Check -> Out for Delivery -> Delivered) with automated WhatsApp/SMS customer milestones.

2. **[Architecture & API] Weight-Based Pricing, Promo Coupons & Machine Utilization Logs**
   Services currently price strictly by fixed per-service cost and flat cloth count. Support wash-and-fold per-kilogram pricing entered at weigh-in, promo/subscription wash-bundle packages, and linking batches to specific machines to auto-increment machine cycle counts toward maintenance thresholds.

3. **[UX & UI] Inline Review Moderation & One-Click Testimonial Promotion**
   Docs note admins can feature positive customer reviews as testimonials, yet Testimonials and Reviews are maintained separately without an Approve/Publish or Promote button. Add explicit approval toggles on incoming Reviews (preventing unmoderated spam on the storefront) and a one-click Promote to Testimonial action.

4. **[Security & Compliance] Damage Claim Photos & Automated Refund Audit Trail**
   Although Refund is referenced in action signals, garment damage/loss disputes require pre-wash intake photos and controlled refund approvals. Add mandatory intake-defect photo attachments on orders and dual-approval audit logs for Stripe/PayPal/cash refunds.

5. **[Master HRMS Integration] Driver Route Shifts, Presser Piece-Rate & Store Payroll**
   Bind assigned pickup/delivery staff and shop attendants to Master HRMS employee rosters so accepted requests respect active driver shifts and completed cloth counts feed piece-rate incentives or overtime calculations in Payroll.
