# Coworking Space Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Coworking Space Management |
| **Full Marketplace Title** | Coworking Space Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Coworking Space Management Software for Shared Offices |
| **Slug / Product ID** | `coworking-space-management-dash-saas-add-on` (WP ID: `21491`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #256 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 8 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 03 April 2025 |
| **Last Updated** | 19 March 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/coworking-space-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/coworking-space-management-detail-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CoworkingSpaceManagement |
| **Captured Media Assets** | 13 Product Images · 37 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 3034 Words |

---

## 2. Core Add-On Function

Powers shared-office and flexible workspace operators with an integrated public booking/subscription storefront and back-office administration suite for amenities, hourly workspace bookings, and Weekly/Monthly/Yearly membership plans. It combines a 13-section CMS website builder with real-time booking cost calculation, Stripe/PayPal checkout, and admin approval workflows.

### Primary Roles & Actors
- **Coworking Space Operator / Community Manager**
- **Coworking Member / Subscriber**
- **Drop-In Desk / Workspace Booker**
- **Accounts & Billing Administrator**

### Key Functional Capabilities
- Coworking Space Dashboard featuring QR booking code, Copy Link sharing, four KPI cards (Total Amenities, Membership Plans, Memberships, Bookings), and a dual-line Bookings & Memberships Trend chart
- 13-section System Setup CMS governing Brand, Banner, Resources, Testimonials, Why Choose Us Services, About/Core Values, FAQ accordion, Contact Map, Social Links, Custom Pages, Newsletter, Plan heading, and Booking hourly rate settings
- Icon-driven Amenity Catalog (Manage Amenities) with individual amenity pricing and Available/Unavailable toggles integrated directly into online workspace checkout
- Card-grid Membership Plan Builder (Manage Membership Plans) defining Weekly, Monthly, or Yearly durations, pricing, included amenities, and Active/Inactive visibility on the Purchase page
- Step-by-step online Workspace Booking & Membership Subscription flow auto-calculating duration x global Price Per Hour plus selected amenities with Stripe/PayPal checkout
- Backend approval & posting workflows transitioning Draft bookings via Post Booking to Paid and Membership approvals to Active/Paid while capturing Contact inquiries and Newsletter subscribers

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Workspace` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Space operators configure their branded website, contact map, custom legal pages, and global hourly rate (Price Per Hour in Booking Section) under System Setup. They define billable Amenities in Manage Amenities and publish tiered Weekly/Monthly/Yearly packages in Manage Membership Plans. Prospective members scan the QR code or visit the site to either subscribe to a membership plan or complete a multi-step workspace booking (choosing amenities and start/end date-times with live cost summary) via Stripe or PayPal. Admins also log manual bookings/memberships in the backend, approve Pending memberships (activating workspace access and expiry dates), and execute Post Booking on Draft bookings to mark them Paid and update dashboard totals.

```mermaid
flowchart TD
  A["System Setup: CMS, Hourly Rate & Active Amenities"] --> B["Publish Weekly/Monthly/Yearly Membership Plans"]
  B --> C{"Visitor Action via QR/Web"}
  C -->|"Workspace Booking"| D["Select Amenities & Date/Time to Live Cost Summary"]
  C -->|"Membership"| E["Select Plan & Subscribe (Stripe/PayPal or Draft)"]
  D --> F["Pay Online or Admin Clicks Post Booking (Draft to Paid)"]
  E --> G["Admin Approves Membership (Active + Paid + Expiry)"]
  F --> H["Update Dual-Line Bookings & Memberships Dashboard"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Hourly & Amenity Price Calculation | Visitor selects Amenities and Start/End Date-Time on the Book Your Workspace page | Multiplies duration by System Setup Booking Price Per Hour and sums selected Amenity Prices in real time | Booking Summary sidebar updates live total cost before proceeding to Stripe or PayPal payment |
| Membership Plan Activation | Admin saves an Active plan in Manage Membership Plans with Duration, Price, and Included Amenities | Registers plan record and publishes its card metadata to the storefront Purchase page | Plan appears on the public Purchase page and inside the backend Manage Memberships dropdown |
| Membership Approval Gate | Admin approves a submitted membership request in Manage Memberships | Sets Plan Expiry Date based on Weekly/Monthly/Yearly duration and transitions plan and payment states | Plan Status updates to Active, Payment Status changes to Paid, confirming member workspace access and updating dashboard metrics |
| Draft Booking Posting | Admin clicks Post Booking on a Draft row in Manage Bookings | Confirms booking settlement against the selected Bank Account and locks booking from Draft edits | Payment Status transitions from Draft to Paid and booking increments Total Bookings and Revenue figures on the dashboard |
| Lead & Newsletter Capture | Website visitor submits Send a Message on Contact page or enters email in Stay Connected footer | Stores inquiry subject/message or subscriber email with timestamp | Records appear automatically in Manage Contacts and Manage Newsletters for community outreach |


### Documented State Transitions
- Status updates to Active and the Payment Status changes to Paid, confirming the member’s access to the workspace
- Status updates to Paid, and the booking is counted in the Total Bookings and Revenue figures on the dashboard, giving

---

## 5. Changelog & Version History

- **Published:** 03 April 2025 | **Last Updated:** 19 March 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Coworking Space Management Updated |
| `v6.8` | October 9th 2025 | Updated | Add-on : Coworking Space Management Updated |
| `v6.2` | April 16th 2025 | Added | Add-on : Coworking Space Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Physical Room/Desk Inventory, Capacity Limits & Conflict-Free Calendar**
   Replace the single global Price Per Hour rate with discrete bookable resources (Hot Desks, Dedicated Desks, Conference Rooms, Private Offices) featuring individual hourly/daily rates, seat capacities, and real-time slot conflict blocking.

2. **[Architecture & API] Smart Access Control (QR/RFID Door Lock) & Wi-Fi Provisioning Webhooks**
   Emit lifecycle webhooks when a Membership becomes Active or reaches Plan Expiry Date (and during Paid booking windows) to auto-provision and revoke smart-door credentials (Kisi/Salto/Brivo) and captive-portal Wi-Fi codes.

3. **[Workflow & Automation] Included Meeting-Room Credit Allowances & Automated Subscription Renewals**
   Allow Membership Plans to bundle monthly complimentary meeting-room hours/print credits with overage billing, and enable recurring Stripe/PayPal auto-renewal with automated pre-expiry reminders.

4. **[UX & UI] Interactive Coworking Floorplan Picker & Member Self-Service Portal**
   Give visitors a clickable interactive floorplan to pick specific desks/rooms during online booking, and add an authenticated Member Portal to download GST/VAT invoices, view remaining credits, and book add-on rooms.

5. **[Master HRMS Integration] Hybrid Workforce Desk Allocation & Community Staff Shift Sync**
   Integrate with Master HRMS so enterprises can use the module internally for hybrid-employee hot-desking tied to employee attendance/departments, while coworking operators sync front-desk community staff rosters and facility shifts.
