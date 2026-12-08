# Vehicle Booking Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Vehicle Booking Management |
| **Full Marketplace Title** | Vehicle Booking Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Vehicle Booking System Software for Fleet Reservations |
| **Slug / Product ID** | `vehicle-booking-management-dash-saas-add-on` (WP ID: `9100`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #140 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 28 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 January 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/vehicle-booking-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/vehicle-booking-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fleet,VehicleBookingManagement |
| **Captured Media Assets** | 8 Product Images · 32 Documentation Screenshots |
| **Documentation Depth** | 25 Sections · 3563 Words |

---

## 2. Core Add-On Function

The Vehicle Booking Management add-on—built as a commercial passenger-transport and charter extension atop the required Fleet Add-On—combines route-scheduled seat reservations, online customer self-service booking, payment verification, and public website CMS tools with Fleet-linked fuel, incident, and maintenance logging. Operators define point-to-point Routes with boarding/dropping times and fares, package them into icon-featured Services (auto-resolving the route's Fleet vehicle), and let travelers search live seat availability by origin, destination, and date. Integrated Blogs, Customer Reviews, Contacts, and Newsletter Subscribers create a complete direct-to-rider digital storefront.

### Primary Roles & Actors
- **Transport Operations Manager**
- **Ticketing & Route Dispatcher**
- **Fleet Maintenance & Fuel Clerk**
- **Passenger / Online Rider**

### Key Functional Capabilities
- Booking Dashboard presenting a scannable QR code, Copy Link button, and 4 live KPI cards (Total Bookings, Active Routes, Total Vehicles, Total Reviews)
- Route & Service Configuration defining Fleet-linked Routes (Vehicle, Starting Point, Dropping Point, Start/End Time, Price) and Manage Services (Route auto-populates Vehicle, Rent, Media Library galleries, and priced icon Features)
- Real-Time Route & Seat Search Booking engine filtering available Fleet vehicles by From, To, and Onward Date with live Available Seats count, passenger capture, online payment gateways, and Confirmed/Pending booking status
- Fleet-Synced Operational Logs pulling Vehicles, Fuel Types, and Service Types from the Fleet Add-On to record Fuel Logs, Damage Incidents (Resolved/Unresolved cost tracking), and Maintenance Records (Next Maintenance Due)
- 9-section Public Booking Website CMS (Brand, multi-slide Banner with Highlights, About with Mission/Vision, Features, Social Links, Contact with Google Map iframe, Testimonials, Custom Pages, FAQs) plus Blogs, Reviews, Contacts, and Subscribers

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

After enabling the prerequisite Fleet Add-On (which supplies Vehicles, Fuel Types, and Service Types), transport admins customize the 9-section public booking Website CMS and configure Routes (assigning Fleet vehicles, starting/dropping points, schedules, and fares). Next, they publish bookable Services selecting a Route (which automatically fills the assigned Vehicle) and attaching priced amenity Features and image galleries. Customers or counter staff search From, To, and Onward Date to inspect matching vehicles, departure/arrival times, pricing, and Available Seats, then click Select to book and pay online or via backend verification on Manage Payment (Approve/Reject). Concurrently, operations staff record Fleet-linked Fuel Logs, vehicle Damage Incidents (Resolved/Unresolved), and Maintenance Records while moderating Blogs, star Reviews, Contact inquiries, and Newsletter Subscribers.

```mermaid
flowchart TD
  A["Enable Fleet Prerequisite & Configure 9-Panel Booking Website CMS"] --> B["Define Scheduled Routes (Fleet Vehicle, Start/Drop Points & Fare)"]
  B --> C["Publish Vehicle Services (Auto-Fill Vehicle + Priced Features)"]
  C --> D["Rider or Staff Searches From/To/Date for Available Seats"]
  D --> E["Select Vehicle, Capture Passenger Details & Process Payment"]
  E --> F["Confirm Booking & Verify Payments (Paid/Confirmed)"]
  B --> G["Log Fleet-Synced Fuel, Damage Incidents, Maintenance & Reviews"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Route-to-Service Vehicle Auto-Population | Admin creates a new Service in Manage Services and selects a Route from the dropdown | Resolves the Fleet Vehicle assigned to that Route and appends repeater-configured icon Feature surcharges | Automatically populates the Vehicle field and publishes the thumbnail, route, vehicle, and rent card on the public booking website |
| Live Route & Seat Availability Search | User chooses From location, To location, and Onward Date on Vehicle Bookings and clicks Search | Queries active Routes matching the corridor and calculates remaining Available Seats by subtracting booked seats for that date | Displays matching vehicles in a selectable table showing Boarding/Dropping Points, Start/Dropping Times, Price, and Available Seats |
| Payment Verification & Booking Confirmation | Clerk reviews a booking payment in Manage Payment and clicks Approve/Verify or Reject | Updates payment status (Paid/Pending/Rejected) and cascades confirmation status (Confirmed/Pending) onto the Booking Number | Issues downloadable booking confirmation receipts and updates live Dashboard Total Bookings |
| Cross-Module Fleet Fuel, Incident & Maintenance Logging | Staff logs a Fuel Refill, Damage Incident (Resolved/Unresolved), or Maintenance Record selecting a Fleet Vehicle | Pulls Vehicle, Fuel Type, and Service Type master data directly from the prerequisite Fleet Add-On and persists cost and due dates | Populates filterable operational cost tables by Vehicle, Fuel Type, and Incident Status for fleet reliability tracking |


### Documented State Transitions
- status from the dropdown (Resolved, Unresolved), and click the Apply button to filter the data or the Clear butt

---

## 5. Changelog & Version History

- **Published:** 27 January 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.4` | January 31st 2024 | Added | Add-on : Vehicle Booking Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Interactive Visual Bus/Van Seat-Map Picker, Round-Trip Support & v8.x RTL Upgrade**
   Replace numeric seat counts with an interactive visual seat-map selector (window/aisle/sleeper) supporting round-trip bookings and promo codes, and bring the module up to the v8.x responsive/RTL UI baseline.

2. **[Workflow & Automation] Unify Duplicate Fuel/Maintenance Logs with Core Fleet & Auto-Block Damaged Vehicles**
   Write Fuel Logs, Maintenance Records, and Unresolved Damage Incidents directly into the core Fleet Add-On ledger (preventing double-entry) and automatically suspend online route bookings whenever a vehicle has an Unresolved critical incident or overdue maintenance.

3. **[Architecture & API] QR Boarding Pass Manifest & Live Boarding-Point Pickup Tracking**
   Generate scannable QR passenger e-tickets with a driver boarding manifest app to mark riders Checked-In/No-Show at each boarding point and stream live bus/shuttle ETA links to passengers.

4. **[Master HRMS Integration] Route Driver Roster Sync & Commercial Hours-of-Service Compliance**
   Assign drivers from Master HRMS rosters directly to scheduled Routes, automatically checking commercial driver license validity and maximum daily driving hours before confirming multi-leg schedules.
