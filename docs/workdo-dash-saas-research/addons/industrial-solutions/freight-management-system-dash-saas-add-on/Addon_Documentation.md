# Freight Management System — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/freight-management-system-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Freight Management System – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage freight operations, shipments, and logistics in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/freight-management-system-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FreightManagementSystem |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 1123 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Accounting, Account, Sales, Invoice, System Setup, Workflow |
| **Detected UI Actions** | Create, Submit, Edit, Delete, Convert, Reject, View, Send |

---

## 2. End-to-End Functional Flow Explanation

Freight operators configure System Setup first—defining Price matrices (Weight, Volume, Service rates), Container assets (codes, dimensions, volumes, availability toggles), and freight Services (cost vs. sale prices)—and register Freight Customers with portal accounts. Shippers or staff submit Booking Requests specifying transport mode (Air, Ocean, or Land), loading and discharge ports, vessel, barcode/tracking numbers, and customs/cargo attachments. Approved bookings convert into active Shipments managed through Accept/Reject pop-ups and a 5-tab shipping workspace where selecting a Container auto-fills quantity/volume and selecting a Pricing rule calculates Weight-, Volume-, or Service-based sale prices. Completed shipment orders automatically generate Freight Invoices tracked across Paid, Unpaid, and Partially Paid states via quick Add Payment modals.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Pricing Matrices, Containers & Cost/Sale Services"] --> B["Register Freight Customers & Share Booking Request Link"]
  B --> C["Submit Multimodal Booking (Air, Ocean, or Land) + Docs"]
  C --> D["Convert Booking to Shipment & Confirm Accept/Reject"]
  D --> E["Manage 5-Tab Shipment (Containers Auto-Fill, Billing Basis, Routes)"]
  E --> F["Generate Freight Invoice from Shipment Order"]
  F --> G["Record Invoice Payments & Monitor Dashboard Payment Graph"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Shipment Acceptance Gate | Operations planner clicks Accept on a converted Shipment and confirms Yes in the confirmation pop-up | Locks shipment approval state, transitions status from Draft to Accept, and disables reversal buttons | Removes both Accept and Reject action buttons from the row and enables full 5-tab operational execution |
| Container Selection Auto-Fill | Dispatcher selects a Container from the System Setup dropdown inside the Shipment Containers/Order tab | Fetches configured container size, UOM, capacity quantity, and cubic volume metadata | Automatically populates Quantity and Volume fields and recalculates billing estimates based on selected Weight, Volume, or Service pricing |
| Shipment-Driven Invoice Creation | Freight coordinator finalizes shipment Order/Service billing lines | Aggregates container, weight/volume rate, and service sale prices into a non-manual system-generated freight invoice | Populates Manage Invoices with clickable invoice number, due amount, and synchronized shipping Invoice Status (Waiting for payment -> Partially Paid -> Paid) |
| Modal Payment Settlement | Accountant clicks Add Payment on an Unpaid or Partially Paid freight invoice and submits payment details | Applies payment amount against Due Amount, updates invoice status, and reflects cash inflow on the dashboard timeline | Updates both the Invoices table and the Dashboard Invoice Payment graph in real time |


### Documented Data Table Schemas
- **Columns:** serial number, customer name, and email address
- **Columns:** serial number, shipping name (which shows shipping details when clicked), transport type, direction, customer name, loading port, discharge port, status (Draft, Accept, Reject, Delivered, Complete), and invoice status (Nothing to invoice, Waiting for payment, Partially Paid, Paid)
- **Columns:** Container (dropdown from System Setup), Quantity, and Volume, where selecting a container automatically fills the quantity and volume fields
- **Columns:** serial number, invoice number (which shows invoice details when clicked), customer, issue date, due date, due amount, and status (Paid, Unpaid, Partially Paid)


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Freight Management System Introduction

The Freight Management System Add-On simplifies freight operations by managing customers, bookings, shipments, invoices, pricing, containers, and services in one platform. It provides a dashboard overview, shipment tracking, automated calculations, and efficient workflow management to improve business operations.

### How to Install the Add-On?

To Set Up the Agriculture Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Freight Management System Add-On?


#### Dashboard

- The Dashboard provides a central overview of your freight operations and key business metrics. It includes a Copy Link button that allows you to copy the link used for creating a frontend Booking Request, making it easy to share with customers for direct booking submissions.
- The dashboard displays four main statistics: Total Customers, showing the number of registered customers; Total Bookings, displaying all booking requests; Total Shipments, showing active shipments; and Total Invoices, indicating the total number of invoices generated.
- The Invoice Payment graph displays the date each invoice was created, along with the corresponding payment amount, allowing you to track payment trends over time.
- The Recent Invoices section displays the most recently created invoices for quick access, while the Recent Shipments section shows the most recently created shipments for immediate tracking.

- **UI Screenshot:** `freight-management-system-dash1.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash1.webp))

#### Manage Customer

- To create a new customer, click the “Create” button on the customer page. Enter the customer’s name, email, and password for their account access. Fill in their complete address information, including city, state, country, zip code, and detailed address. Click “Submit” to create the customer profile.
- The list page shows all customers in a table with columns for serial number, customer name, and email address.
- In the Actions column, click the “Edit” button to modify customer information or the “Delete” button to remove a customer from the system.

- **UI Screenshot:** `freight-management-system-dash2.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash2.webp))

#### Manage Booking

- To create a new booking request, click the “Create” button on the booking page. Choose the transport method by checking the Air, Ocean, or Land Radio Button options.
- Enter the customer name and customer email address. Fill in the loading port and discharge port information.
- Specify the vessel details and select the booking date using the date picker. Enter the BarCode and Tracking Number, then upload any required attachment files. Click “Submit” to create the booking request.
- The list page displays all booking requests with columns showing serial number, booking name (which shows booking request details when clicked), customer, vessel, transport method, and status (Draft, Accept, Convert, Complete, Reject).
- The Actions column provides several options: “Accept” opens a popup to create a customer, and once the customer is created, the Accept button changes to Convert to Ship.
- “Reject” shows a confirmation popup, and upon clicking Yes, both Accept and Reject buttons are removed. “Convert to ship” displays a confirmation popup, and upon clicking Yes, the button changes to Already Converted to Shipping.
- “Already Converted to Shipping” displays the associated shipping details when clicked. Additional actions include the “View” button to show booking request details, the “Edit” button to modify bookings, and the “Delete” button to remove booking requests.

- **UI Screenshot:** `freight-management-system-dash3.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash3.webp))

#### Manage Shipping

- The shipping module manages all active shipments in your system. The list page displays all shipments without a form creation section, as shipments are created through the booking conversion process.
- The list page shows shipments with columns for serial number, shipping name (which shows shipping details when clicked), transport type, direction, customer name, loading port, discharge port, status (Draft, Accept, Reject, Delivered, Complete), and invoice status (Nothing to invoice, Waiting for payment, Partially Paid, Paid).
- In the Actions column, “Accept” shows a confirmation pop-up, and after clicking Yes, both Accept and Reject buttons are removed. “View” opens the shipping details with five tabs: Main Carriage displays details related to the main carriage. The Container tab shows table columns for Container (dropdown from System Setup), Quantity, and Volume, where selecting a container automatically fills the quantity and volume fields.
- The Order tab displays Description, Container (from System Setup), Pricing (from System Setup), Billing On (Weight, Volume, Service options), Weight, Volume, Price, and Sale Price, with automatic price updates based on selections and a Create Invoice button appearing after updates.
- Services tab shows Vendor (from Accounting), Service (from System Setup), Quantity, Sales Price, and Total Sales with automatic calculations and repeater functionality. Route tab includes Route Operation, Transport, From, To, Send Date, and Received Date fields with repeater functionality, displaying Route Operations, Source Location, Destination Location, Transport, Cost, and Sale columns with Edit and Delete actions. Additional actions include “Edit” and “Delete” buttons for shipping management.

- **UI Screenshot:** `freight-management-system-dash4.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash4.webp))

#### Manage Invoices

- The invoice module displays all generated invoices without a direct form creation section, as invoices are created through the shipping order process.
- The list page shows all invoices with columns for serial number, invoice number (which shows invoice details when clicked), customer, issue date, due date, due amount, and status (Paid, Unpaid, Partially Paid).
- In the Actions column, “Add Payment” opens a pop-up allowing you to make a payment for the invoice, and “Delete” removes the invoice from the system.

- **UI Screenshot:** `freight-management-system-dash5.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash5.webp))

#### System Setup


##### Manage Price

- To create a new price entry, click the “Create” button on the price management page. Enter the price name to identify this pricing structure.
- Set the volume price for volume-based calculations, the weight price for weight-based calculations, and the service price for service-based pricing. Click “Submit” to create the price entry.
- The list page displays all price entries with columns showing the price name, volume price, weight price, and service price.
- The Actions column provides an “Edit” button to modify existing price entries and a “Delete” button to remove price entries from the system.

- **UI Screenshot:** `freight-management-system-dash6.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash6.webp))

##### Manage Container

- To add a new container, click the “Create” button on the container management page. Enter the container code and container number for identification.
- Set the status using the toggle button to mark the container as Available or Unavailable. Fill in the container name, size, and size unit of measurement (UOM). Enter the volume price for this container type. Click “Submit” to create the container entry.
- The list page shows all containers with columns displaying the container code, container number, name, size, size UOM, volume, and current status. The Actions column provides “Edit” to modify existing container information and “Delete” to remove containers from the system.

- **UI Screenshot:** `freight-management-system-dash7.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash7.webp))

##### Manage Service

- To create a new service, click the “Create” button on the service management page. Enter the service name to identify the type of service offered.
- Set the cost price for your internal costing and the sale price for customer billing. Click “Submit” to create the service entry.
- The list page displays all services with columns showing the service name, cost price, and sale price.
- The Actions column provides an “Edit” button to modify existing service information and a “Delete” button to remove services from the system.

- **UI Screenshot:** `freight-management-system-dash8.webp` — Freight Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 9 product screenshots and 8 documentation images (updated in v8.6 with responsive and RTL refinements), the UI presents a clean logistics dashboard pairing a top Copy Booking Link button, four stat cards, an Invoice Payment timeline graph, and Recent Invoices/Shipments tables. The centerpiece operational screen is the 5-tab View Shipment workspace separating carriage, containers, order pricing, services, and routing without overwhelming forms.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | `freight-management-system-dash1.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash1.webp) |
| 2 | Manage Customer | `freight-management-system-dash2.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash2.webp) |
| 3 | Manage Booking | `freight-management-system-dash3.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash3.webp) |
| 4 | Manage Shipping | `freight-management-system-dash4.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash4.webp) |
| 5 | Manage Invoices | `freight-management-system-dash5.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash5.webp) |
| 6 | Manage Price | `freight-management-system-dash6.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash6.webp) |
| 7 | Manage Container | `freight-management-system-dash7.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash7.webp) |
| 8 | Manage Service | `freight-management-system-dash8.webp` | Freight Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/freight-management-system-dash/freight-management-system-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 20 February 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Freight Management System Add-on : Freight Management System Updated
- **v5.4** (November 20th 2024) [Updated]: Add-on : Freight Management System Updated
- **v3.6** (February 26th 2024) [Added]: Add-on : Freight Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Bill of Lading (BoL) / Air Waybill (AWB) PDF Generator & Customs Milestones

Generate standardized printable Bill of Lading (Ocean), Air Waybill (Air), and CMR (Land) PDFs directly from the 5-tab Shipment view, and add customs clearance milestones (HS codes, Incoterms, commercial invoice, packing list).

### 6.2 [Architecture & API] Real-Time Container Availability Locking & Multi-Leg Intermodal Tracking

Automatically flip a Container's status to Unavailable while assigned to an active In-Transit shipment (restoring availability upon Delivered/Complete), and support multi-leg port transshipments with carrier AIS/flight tracking API hooks.

### 6.3 [Security & Compliance] Hazardous Goods (DG) Declarations & Immutable Invoice Audit Protection

Add UN hazardous-material classification flags and mandatory MSDS attachment validation on bookings, and replace hard Delete on Freight Invoices with proper credit-note reversals linked to Accounting.

### 6.4 [Master HRMS Integration] Land Fleet Driver Dispatch & Freight Sales Margin Commission Sync

Link Land transport legs to Master HRMS commercial drivers (validating CDL/hazmat certifications and hours-of-service) and compute gross margin (Sale Price minus Service Cost Price) to feed Sales Agent/HRMS commissions.
