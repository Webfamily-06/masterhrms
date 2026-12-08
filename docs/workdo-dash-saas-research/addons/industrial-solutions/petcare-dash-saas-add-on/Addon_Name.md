# PetCare — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PetCare |
| **Full Marketplace Title** | PetCare – Dash SaaS Add-On |
| **SEO Positioning Headline** | Pet Care Management Software for Grooming and Boarding |
| **Slug / Product ID** | `petcare-dash-saas-add-on` (WP ID: `25034`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #230 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 11 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/petcare-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/petcare-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PetCare |
| **Captured Media Assets** | 15 Product Images · 39 Documentation Screenshots |
| **Documentation Depth** | 27 Sections · 5048 Words |

---

## 2. Core Add-On Function

The PetCare Add-On delivers an all-in-one storefront, service booking, grooming membership, vaccination catalog, and pet adoption management platform for pet spas, veterinary wellness centers, boarding kennels, and animal shelters inside WorkDo Dash SaaS. Dual Role-Based Dashboards equip both Center Administrators and Grooming/Care Staff with real-time QR booking links, weekly trend charts, and assigned-service performance metrics. Automated pricing across grooming packages (summing bundled services and vaccines), inline booking/adoption approvals, and paid-adoption immutability locks unify commercial pet services with compassionate adoption workflows.

### Primary Roles & Actors
- **PetCare Center Administrator**
- **Groomer / Pet Care Staff**
- **Pet Owner / Service Customer**
- **Prospective Pet Adopter**
- **Front-Desk Cashier**

### Key Functional Capabilities
- Dual Role-Based Dashboards: PetCare Admin Dashboard (QR Code & Copy Link, Total Bookings, Total Memberships, Pets for Adoption, Total Revenue, Weekly Bookings & Memberships Trend chart) and Staff Dashboard (Assigned Services, Total Bookings, Completed, Total Revenue, Weekly Booking Performance chart)
- 10-Section PetCare Website CMS under System Setup configuring Brand, Multi-Image Hero Banners, Mon-Sun Working Hours (auto-reflected in footer & Contact page), About Us/Milestones/Team, Testimonials, Package Policies cards, FAQ accordion, Contact Map, Social Links, and Custom Pages
- Service & Booking Management defining staff-assigned Services with feature repeaters and handling online/manual Bookings that auto-fill service prices, capture pet breed/species/DOB/gender, and offer inline Approve/Reject buttons on Pending rows
- Vaccination Catalog, Auto-Priced Grooming Packages & Memberships combining Services + Vaccines into automatically priced Grooming Packages, enrolling pets into tracked Memberships (Membership ID), and clearing receipts via dedicated Payments & Membership Payments consoles (`Mark as Cleared`)
- Pet Adoption Showcase & Immutable Request Workflow listing pets with Health Status, Classification Tags, Adoption Amount, and 4 availability states (Available Now, Coming Soon, Adopted, Not Available) alongside inline Approve/Reject Adoption Requests that permanently lock Edit/Delete once payment is recorded
- Customer Engagement Suite capturing website reviews, Contact Us enquiries, and policy transparency across booking and package storefronts

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Workflow` · `Stripe` · `PayPal` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup to brand the public pet center website (Brand, Banners, Mon-Sun Working Hours, About Us/Team, Testimonials, Policies cards displayed on Packages page, FAQs, Contact Map, Social Links, Custom Pages). Catalog configuration defines staff-linked services in Manage Services, clinical shots in Manage Vaccines, and bundled offers in Manage Grooming Packages (auto-calculating package Price from chosen services and vaccines), plus listing shelter animals in Pet Adoptions. Daily operations branch across three revenue/service streams: pet owners book grooming/care online or via Manage Bookings (auto-filled price, inline Approve/Reject, settled via Manage Payments `Mark as Cleared`); recurring clients purchase grooming packages in Manage Memberships (tracked via Membership Payments); and adopters apply for Available Now pets through Adoption Requests (inline Approve/Reject plus offline Add Payment that locks the adoption record against future edits/deletions). Both Admin and Staff Dashboards update weekly performance charts in real time.

```mermaid
flowchart TD
  A["Configure Storefront CMS, Hours, Services & Vaccines"] --> B["Build Auto-Priced Grooming Packages & Adoption Listings"]
  B --> C{"Customer Journey"}
  C -->|"Service Booking"| D["Submit Pet Booking -> Approve/Reject -> Clear Payment"]
  C -->|"Grooming Membership"| E["Enroll Pet in Package -> Clear Membership Payment"]
  C -->|"Pet Adoption"| F["Submit Adoption Request -> Approve & Record Payment"]
  F --> G["Lock Paid Adoption Record & Update Pet Availability"]
  D --> H["Update Admin & Staff Weekly Performance Dashboards"]
  E --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Auto-Calculated Grooming Package Pricing | Admin creates a Grooming Package selecting multiple Services and Vaccines from Manage Services and Manage Vaccines | Sums configured base prices of all selected Services and Vaccines dynamically alongside package Features | Auto-populates the Grooming Package Price and publishes the package with associated Policies cards onto the storefront Packages page |
| Inline Pending Booking Approval | Center Admin clicks inline Approve or Reject on a Pending row in Manage Bookings | Validates selected service price, pet metadata, and staff assignment, transitioning Booking Status to Approved or Rejected without opening the detail modal | Updates Booking Status badge immediately and updates Assigned Services / Total Bookings on the assigned Staff Dashboard |
| Payment Clearance Verification | Cashier clicks Mark as Cleared on a Pending entry in Manage Payments or Membership Payments | Transitions payment status from Pending to Cleared against Reference Number and Payment Date | Confirms transaction clearance and increments Total Revenue KPIs on Admin and Staff Dashboards |
| Adoption Payment Recording & Immutability Lock | Admin clicks Payment on an offline Adoption Request and submits Add Payment | Records payment amount/date against the Request Number, updates Payment Status, and locks the request row against further mutation | Permanently disables Edit and Delete actions on the paid Adoption Request to protect adoption financial and custody records |
| Working Hours Storefront Synchronization | Admin toggles Monday-Sunday Working Hours open/closed switches and hours in System Setup and clicks Save Changes | Saves weekly operating schedule into site configuration | Automatically renders updated Opening Hours across the footer of every website page and on the Contact Us page |


### Documented State Transitions
- status from the dropdown (Available Now, Coming Soon, or Adopted, Not Available)

---

## 5. Changelog & Version History

- **Published:** 28 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : PetCare Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : PetCare Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Persistent Pet Profile Registry & Automatic Vaccination Booster Reminders**
   Currently pet details (Pet Name, Breed/Species, DOB, Gender) must be re-typed manually on every Booking and Membership record. Introduce a centralized Pet Profile entity tied to each Customer storing vaccination dates, allergies, temperament/bite warnings, and grooming coat notes—and auto-send vaccination booster reminders 14 days before due dates.

2. **[Workflow & Automation] Auto-Mark Pet Adopted Upon Paid Adoption & Groomer Slot Conflict Guard**
   Paid Adoption Requests lock against edits, yet Pet Adoptions availability (`Available Now` -> `Adopted`) must still be manually flipped, risking duplicate adoption requests for the same animal. Automatically flip Pet Availability to Adopted upon Adoption Request approval/payment, and enforce staff-level time-slot conflict checks against Working Hours in Manage Bookings.

3. **[UX & UI] Membership Session Quota Redemption Tracker & Boarding Kennel Calendar**
   Memberships bundle grooming services and vaccines without tracking how many package sessions a pet has redeemed vs. remaining. Add a per-membership redemption punch-card (e.g., 2 of 6 washes used, Rabies vaccine administered) and an optional Kennel/Cage occupancy calendar for overnight pet boarding.

4. **[Security & Compliance] Digital Veterinary Waiver, Microchip Registry & Adoption Screening Form**
   Pet grooming and adoption carry animal welfare and legal liability. Require signed grooming medical waivers (acknowledging matting/anesthesia risks), microchip ID fields on Pet Adoptions, and structured home-check/adopter screening questionnaires before approving Adoption Requests.

5. **[Master HRMS Integration] Groomer Shift Schedules, Veterinary License Tracking & Service Commissions**
   Bind Manage Services staff assignments and the Staff Dashboard directly to Master HRMS employee rosters so Working Hours respect staff leave/shifts, vet-tech certifications stay current, and Completed booking revenue auto-calculates groomer commission tiers in Payroll.
