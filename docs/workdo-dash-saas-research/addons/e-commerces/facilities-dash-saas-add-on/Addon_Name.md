# Facilities — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Facilities |
| **Full Marketplace Title** | Facilities – Dash SaaS Add-On |
| **SEO Positioning Headline** | Facility Management Software for Building Service Control |
| **Slug / Product ID** | `facilities-dash-saas-add-on` (WP ID: `15834`) |
| **Primary Category** | e-Commerces (`e-commerces`) |
| **All Categories** | e-Commerces |
| **Catalog Popularity Rank** | #143 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 28 sales · 4.2/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/facilities-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/facilities-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Facilities |
| **Captured Media Assets** | 19 Product Images · 24 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 3265 Words |

---

## 2. Core Add-On Function

The Facilities Add-On is an end-to-end commercial space booking, service monetization, and facility storefront CMS module for WorkDo Dash SaaS. It combines a branded public self-booking website (with QR sharing, hourly slot calculators, FAQs, and custom CMS pages) with an operational backend featuring space/amenity catalogs, weekly working-hours schedules, Kanban booking order boards, and multi-gateway payment receipt management (Stripe, PayPal, Cash).

### Primary Roles & Actors
- **Facility Operations Manager**
- **Space & Front-Desk Coordinator**
- **Finance / Booking Payments Clerk**
- **Website & Brand Content Admin**
- **External Client / Internal Space Booker**

### Key Functional Capabilities
- Facilities Dashboard featuring a scannable booking QR Welcome Card with Copy Link button and live summary cards for Total Spaces (active count), Total Bookings (today's count), and Total Revenue
- Multi-Space & Weekly Working Hours configuration capturing building/floor Location, Capacity, Amenities tags, custom Specifications, Active/Inactive status, and per-day open/Day Off schedules rendered in a card layout
- Four-tab Facility Service builder (Details with auto-generated SKU and Taxes, Pricing with Sale/Purchase price, Media with Main + Gallery images, and capacity/duration controls)
- Flexible multi-slot Facility Bookings engine automatically computing Total Amount (total selected hours x hourly rate) and capturing customer contact details
- Visual drag-and-drop Facility Booking Order Kanban board transitioning reservations across Pending, Confirmed, Completed, and Cancelled columns with live card counts
- Payment Transactions ledger tracking Stripe, PayPal, and Cash receipts (Booking Number, Transaction ID, Amount, Date) with method filters, detail View, and PDF Receipt downloads alongside a 7-section System Setup website CMS (Brand, Banner, Page Titles, Features & CTA, Footer, FAQs, Custom Pages) and Contact inquiry inbox

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Workspace` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Setup starts across two tracks: first, configuring the public portal under System Setup (Brand logos/favicon/welcome card, Homepage Banner, Page Titles, Features & CTA, Footer contact icons, expandable FAQs, and rich-text Custom Pages with footer toggles); second, defining physical Facility Spaces (building, floor, capacity, amenities, specifications), setting per-space weekly open/Day Off Facility Working Hours, and authoring bookable Facility Services via the 4-tab wizard (Details, Pricing, Media). Customers visit the public Homepage or Facilities Page (scanning the Dashboard QR code or filtering by space categories like Conference Room A, Training Center, Auditorium, or Laboratory A), choose a service, date, and one or more open hourly slots (seeing live hourly-rate calculation), and pay via Stripe, PayPal, or Cash (staff can also create bookings directly in the backend). Bookings land on the Facility Booking Order Kanban board where coordinators drag cards from Pending -> Confirmed -> Completed (or Cancelled), while finance teams filter Payment Transactions, download PDF receipts, and answer Get Expert Assistance inquiries in Manage Contacts.

```mermaid
flowchart TD
  A["Configure 7-Section Facility CMS, FAQs and Custom Pages"] --> B["Create Facility Spaces, Amenities and Weekly Working Hours"]
  B --> C["Build Facility Services via 4-Tab Pricing and Media Wizard"]
  C --> D["Share Booking Portal URL or Dashboard QR Code"]
  D --> E["Book Service Date and Multiple Hourly Slots"]
  E --> F["Auto-Calculate Hourly Total and Process Stripe/PayPal/Cash"]
  F --> G["Manage Booking Lifecycle on 4-Column Kanban Board"]
  G --> H["Download PDF Payment Receipts and Track Dashboard Revenue"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Hourly Slot & Price Calculation | Customer or staff selects a Facility Service, Booking Date, and one or more available time slots | Cross-checks selected date against the Space's Facility Working Hours (blocking Day Off dates) and multiplies total selected hours by the service hourly rate | Displays live Booking Summary with Selected Time and computed Total Amount before confirmation |
| Kanban Lifecycle Drag-and-Drop | Coordinator drags a booking card between Pending, Confirmed, Completed, and Cancelled columns on Facility Booking Order | Persists the new booking status and recalculates column header badge counts | Moves the card cleanly into the target status lane and updates active booking metrics on the Dashboard |
| Payment Filtering & PDF Receipt | Finance clerk filters Payment Transactions by Stripe, PayPal, or Cash and clicks Download PDF or View | Queries matching transaction records by gateway method and renders a formatted PDF receipt with Transaction ID and booking metadata | Opens transaction details modal or downloads a customer-ready PDF payment receipt |
| Multi-Tab Service Creation & CMS Publish | Admin completes the 4-tab Facility Service wizard (clicking Generate SKU) or clicks Save Changes across System Setup CMS panels | Generates unique SKU, persists service pricing/gallery assets, and publishes custom pages/FAQs/banners to the storefront | Renders updated facility cards (with building location, capacity, amenity tags, hourly price, View Details, and Book buttons) on the live Facilities Page |
| Public Contact Inquiry Capture | Visitor submits the frontend Get Expert Assistance contact form | Validates Full Name, Email, Phone, Subject, and Message and stores inquiry in backend Manage Contacts | Displays the new inquiry row with View and Delete actions for front-desk follow-up |


### Documented State Transitions
- Status from the dropdown (Active or Inactive)
- Status from the Filter by Status dropdown (Active or Inactive)
- Status from the dropdown menu (Active or Inactive)
- Status from the Filter by Status dropdown (Active or Inactive)

---

## 5. Changelog & Version History

- **Published:** 19 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.4` | July 19th 2024 | Added | Add-on : Facilities Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Buffer Cleanup Times, Recurring Room Bookings, and Cancellation Refund Policies**
   Support automatic turnaround/sanitization buffer gaps between back-to-back space slots, recurring weekly conference room reservations, and automated cancellation-window refund rules for Stripe/PayPal bookings.

2. **[Architecture & API] Atomic Slot-Locking Concurrency Control and Accounting/Calendar Sync**
   Enforce database/Redis distributed locks on time slots during checkout to prevent double-booking race conditions, export confirmed bookings as ICS calendar invites, and auto-post settled facility revenues into Accounting and Double Entry.

3. **[UX & UI] Unified Floorplan Timeline Calendar View Alongside Kanban Board**
   Add a day/week resource-timeline view (Spaces on Y-axis, Hours on X-axis) next to the Kanban board so front-desk staff can visually inspect room occupancy gaps, move bookings across rooms, and spot capacity overlaps immediately.

4. **[Security & Compliance] Smart Access PIN/QR Check-In Codes and Deposit/Damage Waiver Agreements**
   Issue time-bound check-in QR passes or smart-lock PINs once a booking transitions to Confirmed, and require customers to accept terms/waivers before completing high-capacity auditorium or lab bookings.

5. **[Master HRMS Integration] Internal Employee Desk/Meeting-Room Booking and Facilities Maintenance Dispatch**
   Allow Master HRMS employees to book internal conference rooms, hot-desks, and training centers via SSO at zero charge (charged to Department cost centers when needed) while automatically dispatching cleaning/AV setup tasks to facility staff rosters.
