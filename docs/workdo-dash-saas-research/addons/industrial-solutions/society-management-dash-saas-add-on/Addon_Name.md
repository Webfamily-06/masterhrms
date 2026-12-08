# Society Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Society Management |
| **Full Marketplace Title** | Society Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Housing Society Management Software for Resident Billing |
| **Slug / Product ID** | `society-management-dash-saas-add-on` (WP ID: `22446`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #222 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 12 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 14 May 2025 |
| **Last Updated** | 16 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/society-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/society-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SocietyManagement |
| **Captured Media Assets** | 8 Product Images · 22 Documentation Screenshots |
| **Documentation Depth** | 26 Sections · 3146 Words |

---

## 2. Core Add-On Function

The Society Management Add-On is an end-to-end residential community, HOA, and apartment-complex ERP built on WorkDo Dash SaaS. It unifies physical property hierarchies (towers, floors, auto-numbered apartments, parking spots), owner/tenant residency and document expiry tracking, automated monthly maintenance-cycle billing (square-footage rates, late fees, utility rollups, common-area bills), SLA-tracked resident complaint ticketing with satisfaction ratings, targeted notice boards, gate visitor logs, and service-staff clock-in/clock-out attendance. Property managers gain a single operational command center eliminating manual society registers and spreadsheet billing.

### Primary Roles & Actors
- **Society / HOA Estate Manager**
- **Security Gate Guard / Receptionist**
- **Resident (Apartment Owner / Tenant)**
- **Society Maintenance & Service Staff**
- **Society Treasurer / Billing Clerk**

### Key Functional Capabilities
- Society Operations Dashboard surfacing Total Apartments & key KPIs, Recent Payments (Cleared/Cancelled with tower/unit info), Open & Pending Complaint Tickets, Today's Visitors, and live Service Staff Clock-in / Clock-out monitoring
- Physical Property Hierarchy managing Towers, Floors, Car/Bike/Visitor Parking Spots (Available/Occupied), and auto-numbered Apartments with Area Sqft, dynamic Status-conditional Owner/Tenant assignment, and System Setup Apartment Types
- Owner/Tenant Residency & Compliance Documents capturing move-in/move-out dates, emergency contacts, primary-resident flags, and Resident Documents with Issue Date and Expiry Date tracking
- Automated Maintenance Billing Engine configured via Maintenance Settings (Rate Per Sqft, Due Day, Late Fee %, Grace Period Days) plus Common Area Bills, apartment Utility Bills (`Pay` action), and Draft-to-Published Maintenance Cycles (`Generate Bills` automatically folding in monthly apartment utility bills)
- Resident Helpdesk & Digital Notice Board generating Ticket Numbers with Priority, Staff Assignment, and Resolution Notes + 1-5 Satisfaction Rating, alongside Priority/Expiry-dated targeted Notice Board broadcasts with attachments and export
- Gate Security & Service Staff Operations logging Visitors (Visitor Type, Apartment, Persons, Vehicle, Visit Date/Time), registering Service Staffs with auto-generated Employee IDs/Categories, and recording apartment-level Clock-In / Clock-Out Total Hours

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Bill` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup by defining Apartment Types, Bill Types, Complaint Types, Visitor Types, and Maintenance Settings (Rate Per Sqft, Due Day, Late Fee %, Grace Period Days), followed by constructing the physical complex hierarchy in Manage Towers, Manage Floors, Manage Parking Spots, and Manage Apartments (auto-generating apartment numbers and conditionally showing Owner/Tenant fields based on Available/Occupied/Rented state). Community onboarding registers owners and tenants in Manage Residents and uploads identity/lease files in Manage Resident Documents. Monthly billing logs Common Area Bills and per-unit Utility Bills, then executes Manage Maintenance Cycles: creating a Draft Year/Month cycle auto-sets Due Date from settings, and clicking Generate Bills rolls up square-footage maintenance charges plus that month's apartment utility bills across all units, flipping the cycle to Published and populating Manage Maintenance Bill Payments. Daily estate operations run through Manage Complaints (Assign -> Resolve with 1-5 rating), Manage Visitors, Manage Service Staffs, Manage Staff Attendance (Clock-in -> Clock-out calculating Total Hours), and Manage Notice Board broadcasts—all rolling up live to the Society Dashboard.

```mermaid
flowchart TD
  A["Setup Types, Sqft Billing Rules & Tower/Floor/Parking Hierarchy"] --> B["Create Auto-Numbered Apartments & Onboard Owners/Tenants"]
  B --> C["Record Common Area Bills & Apartment Utility Bills"]
  C --> D["Create Maintenance Cycle & Click Generate Bills"]
  D --> E["Publish Bills (Sqft + Utilities) & Collect Payments"]
  B --> F["Log Resident Complaints (Assign to Staff & Rate Resolution)"]
  B --> G["Track Gate Visitors & Service Staff Clock-In/Clock-Out"]
  B --> H["Broadcast Targeted Priority Notice Board Announcements"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Conditional Apartment Occupancy Form Logic | Estate Manager selects Apartment Status (Available, Occupied, or Rented) in Manage Apartments | Evaluates occupancy rule set to expose only legally valid resident relationship selectors while auto-generating Apartment Number for the chosen Tower and Floor | Hides Owner/Tenant fields when Available, shows Owner only when Occupied, and shows both Owner and Tenant when Rented alongside Parking Spot assignment |
| Maintenance Cycle Batch Bill Generation | Treasurer creates a Draft Maintenance Cycle for Year/Month and clicks Generate Bills | Applies Maintenance Settings (Rate Per Sqft * Apartment Area Sqft, Due Day, Grace Period, Late Fee %), aggregates all apartment Utility Bills for that month, and locks cycle draft edits | Generates itemized bills for every apartment, flips Maintenance Cycle status from Draft to Published, disables Draft-only Edit/Delete, reveals View, and populates Manage Maintenance Bill Payments |
| Complaint Assignment & Satisfaction Resolution | Manager clicks Assign (picking a Staff user) and later clicks Resolve (entering Resolution Notes and 1-5 Satisfaction Rating) | Updates ticket assignee, logs resolution narrative and quality score, and transitions ticket state | Updates Ticket Status in Manage Complaints and decrements Open & Pending Tickets on the Society Dashboard |
| Service Staff Apartment Clock-In / Clock-Out | Gate Guard creates a staff attendance entry at arrival and clicks Clock-out upon departure | Captures Clock In Time and Clock Out Time tied to Staff Employee ID and target Apartment, then auto-calculates Total Hours | Updates row in Manage Staff Attendance and reflects live Service Staff Clock-in / Clock-out status on the Society Dashboard |
| Resident Document & Utility Bill Tracking | Admin uploads a Resident Document with Expiry Date or clicks Pay on a pending Utility Bill | Stores lease/ID validity metadata or processes payment clearance against the specific apartment's bill number | Tracks document compliance status in Manage Resident Documents and updates Recent Payments (Cleared/Cancelled) on the Society Dashboard |


### Documented State Transitions
- status changes to Published, and the View button becomes available

---

## 5. Changelog & Version History

- **Published:** 14 May 2025 | **Last Updated:** 16 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.3` | May 14th 2025 | Added | Add-on : Society Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Late-Fee Accrual, Online Resident Pay Links & Amenities Booking**
   Maintenance Settings captures Late Fee Percentage and Grace Period Days, and features highlight Amenities Booking, yet overdue penalty posting and resident self-checkout remain manual. Add a nightly scheduler that auto-applies late fees post-grace period, emits resident email/WhatsApp pay-now links with instant PDF receipts, and adds a calendar-locked Clubhouse/Pool Amenities Booking screen.

2. **[Architecture & API] Smart Utility Meter Bulk Import & Automated Common-Area Cost Splitting**
   Manually creating per-apartment Utility Bills one by one does not scale for 500-unit societies. Support CSV/IoT smart-meter import (previous vs. current water/electric/gas reading * unit tariff) and optional equal or square-footage pro-rata splitting of Common Area Bills directly into monthly Maintenance Cycles.

3. **[UX & UI] Resident Mobile Gate-Approval App & Pre-Approved Visitor QR Codes**
   Manage Visitors currently logs arrivals passively at the gate without real-time resident approval. Add push/WhatsApp Approve/Deny gate notifications to the target apartment's primary resident and pre-generated single-use Visitor QR/OTP passes for guests and delivery couriers.

4. **[Security & Compliance] Resident Document Expiry Enforcement & Accounting Double-Entry Fund Separation**
   Auto-alert residents and society admins 30 days before tenant lease or police-verification documents expire in Manage Resident Documents, and post Maintenance Bill Payments and Common Area Bills directly into segregated HOA Sinking Fund vs. Operating Fund ledgers in Dash SaaS Accounting.

5. **[Master HRMS Integration] Society Staff Biometric Attendance, Guard Shift Rosters & Maintenance Payroll**
   Unify Manage Service Staffs (auto-generated Employee IDs) and Manage Staff Attendance (Clock-in/Clock-out Total Hours) directly with Master HRMS Employee Profiles, Security Guard Shift Schedules, and monthly Payroll—while keeping domestic helper/vendor gate logs cleanly separated from salaried HOA staff.
