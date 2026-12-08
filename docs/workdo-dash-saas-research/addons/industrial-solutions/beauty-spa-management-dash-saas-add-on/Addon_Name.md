# Beauty Spa Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Beauty Spa Management |
| **Full Marketplace Title** | Beauty Spa Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Beauty and Spa Management Software for Treatment Booking |
| **Slug / Product ID** | `beauty-spa-management-dash-saas-add-on` (WP ID: `9213`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #87 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 58 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 30 January 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/beauty-spa-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/beauty-spa-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BeautySpaManagement |
| **Captured Media Assets** | 11 Product Images · 40 Documentation Screenshots |
| **Documentation Depth** | 30 Sections · 2583 Words |

---

## 2. Core Add-On Function

The Beauty Spa Management add-on powers salons, wellness studios, and spas with 24/7 online treatment reservations, visual booking order kanban workflows, automated receipt generation, promotional offers, memberships, loyalty points, and staff training schedules. It links a customizable consumer storefront directly to backend slot availability—respecting configured daily operating hours and HRM holiday calendars—to prevent off-hours or double bookings. By pairing front-of-house scheduling with loyalty and membership programs, it improves client retention and chair/room utilization.

### Primary Roles & Actors
- **Spa / Salon Manager**
- **Receptionist / Booking Coordinator**
- **Therapist / Beautician Staff**
- **Spa Client / Customer**

### Key Functional Capabilities
- Beauty Spa Dashboard with copyable Booking URL & QR code, KPI summary cards, weekly booking trends chart, interactive appointment calendar, and Recent Appointments feed
- System Setup managing Service Types, daily Working Hours (Mon-Sun checkboxes + open/close times) with automatic HRM Add-On holiday inheritance, and a 9-section storefront CMS (Brand, Banner, Home, Features, About, Contact, Social, Testimonials, Custom Pages)
- Service catalog with treatment photos, Max Bookable Persons, pricing, hours/minutes Duration, assigned staff, plus auto-calculated percentage Service Offers and Membership plans
- 4-column Booking Order Kanban board (Draft, Open, Invoiced, Closed) with drag-and-drop transitions that automatically spawn downloadable PDF Beauty Receipts when moved to Invoiced
- Client Loyalty Program (points earned/redeemed ledger), Payment records tracking reference numbers, and internal Staff Trainings scheduler

### Cross-Module Ecosystem Touchpoints
`HRM` · `System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Spa administrators set up Service Types, daily Working Hours (optionally toggling HRM Holidays ON so company holidays block online slots automatically), and customize the public wellness website CMS. They then publish Services with duration, capacity, price, and eligible staff, optionally attaching limited-time Service Offers (auto-calculating discounted Offer Price) and Membership packages. Clients book treatments online 24/7 (selecting service, date, valid time slot, headcount, and gender preference) or staff create bookings manually; every booking populates the Booking list and enters the Booking Order Kanban board (Draft -> Open -> Invoiced -> Closed). Dragging a booking card into Invoiced automatically generates a downloadable PDF Booking Receipt, while staff record Payments, update Loyalty Program points, and schedule internal Staff Trainings.

```mermaid
flowchart TD
  A["Setup Service Types, Working Hours & HRM Holidays"] --> B["Publish Treatments, Staff, Offers & Memberships"]
  B --> C["Client Books Valid Slot Online or via Reception"]
  C --> D["Create Booking & Spawn Kanban Card (Draft / Open)"]
  D --> E["Perform Spa Service & Drag Card to Invoiced"]
  E --> F["Auto-Generate PDF Beauty Receipt & Record Payment"]
  F --> G["Update Client Loyalty Points & Close Booking"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Working Hours & HRM Holiday Sync | Admin configures Mon-Sun opening/closing hours and switches the Holidays toggle ON in System Setup | Imports active holiday dates from the HRM Add-On and computes valid bookable time windows per service duration | Automatically disables closed weekdays and public holidays on the frontend booking calendar to block out-of-hours appointments |
| Service Offer Discount Calculation | Admin creates a Service Offer, selects a Service, and enters a Discount Amount percentage with Start/End dates | Fetches the base Service Price and computes a locked, read-only Offer Price value for the promotional window | Displays the promotional offer card with crossed-out original price, savings badge, and direct booking button on the website |
| Kanban Drag-and-Drop to Invoiced | Receptionist drags a Booking Order card across the Kanban board into the Invoiced column | Persists the new order status and triggers an automated receipt-creation listener copying customer, service, gender, and price fields | Instantly creates a corresponding row in Booking Receipt with View and Download PDF actions |
| Online Customer Booking Submission | Customer selects Service, Date, available Time Slot, number of Persons, Gender, and contact info on the public storefront | Validates Max Bookable Persons capacity and slot availability, records payment method/status, and creates linked Booking and Booking Order records | Sends booking confirmation details to the client and adds the appointment to the backend Booking list, Dashboard calendar, and Recent Appointments table |


---

## 5. Changelog & Version History

- **Published:** 30 January 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Beauty Spa Management Add-on : Beauty Spa Management Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Beauty Spa Management Add-on : Beauty Spa Management Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Beauty Spa Management Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Beauty Spa Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Loyalty Point Accrual & Membership Credit Redemption**
   Replace manual Loyalty Program point entry with automatic earn/burn rules triggered when a Booking Receipt is paid, and let active Membership holders redeem prepaid treatment quotas seamlessly during online checkout.

2. **[UX & UI] Per-Therapist & Treatment-Room Resource Availability Calendar**
   Upgrade availability checking from global working hours to individual therapist shift calendars and treatment-room capacity so clients can pick a preferred therapist without causing double-booked staff or rooms.

3. **[Master HRMS Integration] Therapist Commission/Tip Tracking & Training Certification Sync**
   Link completed Booking Receipts to Master HRMS payroll for per-treatment therapist commissions and gratuities, and unify the Spa Trainings schedule with Master HRMS L&D records and license renewals.

4. **[Security & Compliance] Digital Client Intake, Allergy Consent Forms & No-Show Deposit Policy**
   Add signed health/allergy intake waivers attached to customer profiles before chemical or medical-spa treatments, and enforce configurable online cancellation fees or deposit holds to reduce no-shows.
