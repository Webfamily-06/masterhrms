# Mobile Service Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Mobile Service Management |
| **Full Marketplace Title** | Mobile Service Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Mobile Phone Repair Shop Software for Device Tracking |
| **Slug / Product ID** | `mobile-service-management-dash-saas-add-on` (WP ID: `10057`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #138 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 30 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 February 2024 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/mobile-service-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/mobile-service-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MobileServiceManagement |
| **Captured Media Assets** | 9 Product Images · 41 Documentation Screenshots |
| **Documentation Depth** | 30 Sections · 2549 Words |

---

## 2. Core Add-On Function

The Mobile Service Management add-on powers smartphone and electronics repair centers with a multi-language public booking and repair-tracking storefront paired with a structured three-stage backend ticketing workflow (`Pending Requests -> Service Requests -> Service History`). It integrates directly with core Product & Service items (`Type = Service`), supports custom drag-and-drop color/icon Tracking Statuses, and isolates management analytics from technician queues via dual Company and Staff dashboards. Automated customer email notifications on request approval and status progression reduce walk-in status inquiries while integrated invoices and payment clearing close the commercial loop.

### Primary Roles & Actors
- **Mobile Repair Shop Manager**
- **Mobile Hardware Technician**
- **Counter / Intake Coordinator**
- **Device Owner / Customer**

### Key Functional Capabilities
- Dual Dashboards: Company Dashboard (Total/Pending/Completed Requests, Total Income, Paid vs. Pending Payment Status pie chart, Recent Payments) and Staff Dashboard (Assigned/Completed/Pending Requests, Total Earnings, My Recent 5 Approved Requests)
- Flexible Operations Setup defining supported Device Brands (Apple, Samsung, etc.), core Product & Service (`Type = Service`) repair offerings, and admin drag-and-drop Tracking Statuses with custom Icons and Colors
- 12-section public Repair Storefront CMS featuring header Language Translate dropdown, Book Service CTA, Service Tracking widget, Our Repair Centre Google Map iframe, weekday Service Hours, FAQs, Testimonials, and Custom Pages
- 3-stage Ticket Pipeline: Pending Requests (Approve/Reject with customer email notification) -> Active Service Requests (Standard/Priority/Emergency, multiple attachments, `Assign Technician`, `End Repair`) -> Service History archive
- Integrated Repair Invoicing & Payment tracking (Pending, Cleared, Cancelled) with printable customer receipts and clickable Service ID full-detail drill-downs

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Contract` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Repair shop owners configure System Setup by registering supported Device Brands, defining custom color/icon Tracking Statuses (reordered via drag-and-drop), publishing core Product & Service items (`Type = Service`), and customizing their multi-language public website (including Google Maps repair center location and weekday Service Hours). Customers submit repair requests online with issue descriptions and attachments—or staff create tickets manually—entering `Pending Requests`. Managers review and click `Approve` (automatically moving the ticket into active `Service Requests` and emailing the customer) or `Reject`. Inside `Service Requests`, dispatchers set priority (Standard, Priority, Emergency), click `Assign Technician` (pushing the ticket onto the technician's Staff Dashboard), advance custom tracking statuses, and click `End Repair` to archive the finished job into `Service History` with linked invoice and cleared payment receipts.

```mermaid
flowchart TD
  A["Setup Device Brands, Drag-Drop Tracking Statuses, Services & Website CMS"] --> B["Customer Books Online or Counter Creates Service Request"]
  B --> C["Review in Pending Requests (Approve + Email or Reject)"]
  C --> D["Move to Active Service Requests & Assign Technician"]
  D --> E["Update Custom Tracking Statuses on Staff Dashboard"]
  E --> F["Click End Repair and Archive to Service History"]
  F --> G["Generate Invoice, Clear Payment & Print Customer Receipt"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Pending Request Approval & Customer Alert | Shop manager clicks Approve or Reject on a customer submission in Pending Requests | Moves approved tickets to the Service Requests table and dispatches an automated status email—or flags rejected tickets in place | Updates Dashboard Pending Requests count, notifies the customer by email, and opens technician assignment actions |
| Technician Assignment & Staff Dashboard Sync | Coordinator clicks Assign Technician on an active Service Request and sets Priority (Standard, Priority, Emergency) | Binds the technician user ID and priority tier to the clickable Service ID record | Surfaces the job in My Recent Requests and increments Assigned Requests on that technician's Staff Dashboard |
| Custom Drag-and-Drop Tracking Status Progression | Company admin orders icon/color Tracking Statuses and technician advances the active repair stage | Persists custom stage order and current device tracking status for public lookup | Displays live color/icon repair progress to the customer via the storefront Service Tracking portal |
| End Repair Archiving & Payment Clearing | Technician clicks End Repair on an active Service Request and finance clears the linked invoice payment | Transitions the ticket out of active Service Requests into Service History and updates payment status from Pending to Cleared | Increments Total Completed and Total Income KPIs, shifts the Payment Status pie chart, and exposes invoice/receipt View inside Service History |


---

## 5. Changelog & Version History

- **Published:** 27 February 2024 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Mobile Service Management Add-on : Mobile Service Management Updated |
| `v6.8` | October 9th 2025 | Updated | Add-on : Mobile Service Management Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Mobile Service Management Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Mobile Service Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] IMEI/Serial Check-In Verification, Passcode Privacy Vault & Device Handover Signature**
   Add dedicated IMEI/Serial validation and carrier-lock check fields during intake, isolate temporary test passcodes in an auto-purged encrypted vault wiped upon `End Repair`, and capture customer digital signatures at drop-off and pickup.

2. **[Workflow & Automation] Spare Screen/Battery Inventory Deduction & Diagnostic Quote Re-Approval**
   Link replacement parts (screens, batteries, charging ports) from warehouse stock directly to active Service Requests with automatic deduction upon `End Repair`, and add an automated mid-repair customer approval link when technicians discover additional water/board damage.

3. **[Architecture & API] WhatsApp/SMS Live Status Webhooks & Thermal Intake Ticket Sticker Printing**
   Broadcast Tracking Status changes over WhatsApp/SMS in addition to email for mobile-first customers, and print compact QR repair-bag stickers to physically tag customer handsets on technician benches.

4. **[Master HRMS Integration] Technician Earnings Commission Automation & Micro-Soldering Skill Routing**
   Synchronize the Staff Dashboard Total Earnings figure with Master HRMS payroll based on completed Service History repair complexity, and auto-route Emergency or board-level jobs to certified Level-3 technicians.
