# CMMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/cmms-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | CMMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage maintenance tasks, assets, and work orders in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/cmms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CMMS |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 1512 words |
| **Embedded Workflow Screenshots** | 13 images |
| **Cross-Module References** | POS, Sales, Invoice, Webhook, Workflow, Zapier, Twilio, Slack, Telegram, WhatsApp, Procurement, Assets |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Setup starts by registering plant Locations (each automatically receiving a scannable QR code and copyable Work Request link), creating Suppliers, and cataloging machinery Components linked to locations and spare Parts pulled from WorkDo's Product & Service inventory. Maintenance managers schedule recurring Preventive Maintenance (PMS) tasks with parts, invoices, and time logs, while floor staff submit reactive breakdowns via QR scans or the Work Orders module. Technicians execute assigned work orders, attach consumed parts and reports, click Task Completed to record actual labor duration, and trigger automated notifications over Email, Slack, Telegram, Twilio, or WhatsApp; parts replenishment flows through the Suppliers and POS/Purchase Order views.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register Plant Locations & Generate QR Links"] --> B["Catalog Machinery Components, Parts & Suppliers"]
  B --> C["Schedule Preventive Maintenance (PMS) Tasks"]
  A --> D["Submit Reactive Request via QR or User Dashboard"]
  C --> E["Assign Work Order with Priority & Instructions"]
  D --> E
  E --> F["Consume Parts, Log Completion Time & Reports"]
  F --> G["Emit Alerts & Replenish Stock via Supplier POs"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Location QR Code & Request Intake | Operator scans a location's QR code or opens its copied Work Request Link and submits a fault form | Binds the request to the encoded plant Location ID, assigns initial Pending status, and dispatches notification webhooks (Email/Slack/Telegram/WhatsApp) | Creates a new request visible on the requester's User Dashboard and in the Maintenance Manager's location-filtered Work Orders queue |
| Dashboard Location Context Switch | Maintenance Manager selects a different site from the top location dropdown on the CMMS Dashboard | Re-queries Total PMs, Completed Work Orders, open counts, and daily time-series work order metrics scoped to that facility | Dynamically updates the four KPI cards, Work Orders line chart, and active location QR code widget |
| Work Order Completion & Time Logging | Assigned technician clicks the Task Completed button on a Work Order and submits consumed hours | Records labor duration against the work order, updates status to Completed, and associates logged Parts and diagnostic Reports | Marks the request completed with a green indicator on both admin and user dashboards and fires completion alerts to configured channels |
| PMS & Parts Purchase Tracking | Supervisor opens a Preventive Maintenance or POS record and adds spare parts linked to base Product & Service items and a Supplier | Links product SKU metadata, supplier terms, PO date, and expected delivery date into the maintenance cost and procurement ledger | Populates the Parts, Invoice, and POS tables so managers can track repair spend and incoming spare deliveries per location |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

CMMS is a comprehensive solution designed to efficiently manage procurement, sales, maintenance, and outsourcing activities across multiple work locations. It simplifies complex business processes through a transparent and user-friendly interface, enhancing team productivity with streamlined work order and request management. Serving as a central communication hub, CMMS enables effortless updates and document sharing among team members. Ideal for multi-location businesses, it offers centralized control and oversight, allowing operations to be monitored and managed from a single platform. CMMS also supports automatic preventive maintenance scheduling to reduce downtime and ensure machinery efficiency, while providing detailed reports on individual components, including associated documentation, images, repair manuals, and warranties—making it an essential tool for proactive asset management.

### How To Install the Add-On?

To Set Up the CMMS Add-On you can follow this link: Setup Add-On.

We have some actions in the CMMS Add-On for which the users will receive mail once it’s done. You can also send real-time and automated notifications to your users with the help of notification Add-Ons.

- Slack
- Telegram
- Twilio
- WhatsApp (Twilio)
- WhatsApp API
- SMS
- Discord
- Rocket Chat
- Fast2SMS
- VonageSMS
- Sinch SMS
- Telesign SMS
- Whatsender
- MSG91
- Plivo SMS
- Zita SMS

There are also other Add-Ons that are integrated with the CMMS Add-On.

- Activity Log
- Calendar
- Custom Field
- Form Builder
- Make
- Outlook Calendar
- Pabbly Connect
- Spreadsheet
- ToDo
- Webhook
- Workflow
- Zapier

### How to use the CMMS Add-On?


#### 1. Dashboard

- The CMMS Dashboard provides a comprehensive overview of your maintenance operations and performance metrics, with all data displayed based on your selected location from the dropdown menu.
- The dashboard displays four summary cards at the top showing Total PMs with the count of preventive maintenance tasks, Completed Work Orders displaying finished maintenance activities, Open Work Orders highlighting pending tasks that require attention, and Components showing the total number of tracked equipment and assets.
- The dashboard includes visual analytics with a Work Orders line chart that tracks maintenance activity trends over time for your selected location, helping you monitor daily workload patterns and identify peak maintenance periods, and a Work Order Overview pie chart showing the distribution of work orders across different statuses (Open, In Progress, Planning, Scheduling, Suspended).
- The welcome section features a QR code for quick maintenance request submission and a Copy Link button that generates a shareable link to your location-specific dashboard, making it easy to collaborate with team members.
- The Recent Work Orders section lists the latest maintenance activities with work order titles, location names, current status badges (Open, Completed), and dates for quick reference and immediate action.

- **UI Screenshot:** `cmms-dash1.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash1.webp))

##### User Dashboard:

- The User Dashboard provides a personalized view of all your work requests, giving you instant access to track your maintenance needs and service requests.
- Three summary cards at the top display Total Requests showing all submissions you’ve made, Pending requests awaiting review or action, and Completed requests marked with a green checkmark.
- The Work Order History table lists all your submitted requests with details including request name, location, component, due date, priority level (High, Medium, or Low), and current status badges (Open, Completed).

- **UI Screenshot:** `cmms-dash2.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash2.webp))

#### 2. Location Management

- On the location page, you can easily create with the help of the create button at the top and adding new locations by entering the name and address.
- There is a QR Code button in the Actions column. When the QR code is scanned, it opens a link that takes you directly to the Work Order Request page.
- In the action column, there is an option for a Copy Work Request Link. If you copy that link, you can create new work requests easily. A form will be displayed in front of you where you can add all the details related to work orders like Request Title, Problem Description, name, email, select the problem of the component from the dropdown, and add pictures and documents.

- **UI Screenshot:** `cmms-dash3.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash3.webp))

- **UI Screenshot:** `cmms-dash4.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash4.webp))

#### 3. Work Order Tracking

- In the Work Order section, you’ll find a detailed overview of all your maintenance tasks categorized by priority and status.
- You can quickly create new work orders using the Create button. Add all necessary details such as the work order name, priority, location, components, date and time, assigned user, instructions, and tags. You can efficiently track progress within the same panel.
- You can also change the status of the work order Task Completed button is given for task completion, if you click on that you can add the time you have consumed to complete that work order.
- If you click on the view button of the work order page, you can view all the details of that work order, like component, work order details, assignment details, reports, Parts, Log time, Invoice, and POS.
- In the Component section, the components selected while creating the work order are displayed. You can view and see all the details of the work order. In the Report section, recent work orders are displayed month-wise and the purchased and not purchased parts.
- You can create parts from the base or directly assign parts which are already created to and you can edit and delete as per your choice.
- In the Invoice section, you can create invoices with details such as the cost, description, and receipt upload. You can also edit, and delete invoices.
- In the POS section, you can create a new POS entry using the Create button. Enter all required details, including Location, Supplier, User, Purchase Date, and Delivery Date. You can also add items created from the base (only items with the Part type will be visible). POS entries can be edited or deleted as needed.
- You can create a log time for a work order by adding hours and minutes, entering the date and description, and selecting a user. This log time can be edited or deleted at any time.

- **UI Screenshot:** `cmms-dash5.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash5.webp))

- **UI Screenshot:** `cmms-dash6.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash6.webp))

#### 4. Component & Part Management

- The Component section helps you manage all the components associated with your machinery or processes by allowing you to add new ones and edit current entries with complete details.
- You can create a component by adding all necessary details such as name, sku, location, component thumbnail, tags, category, assigned date, description, link, model, brand, operating hours, original cost, purchase cost, serial number, service contact, expiry date, description, and by uploading a warranty document.
- The Parts will be shown according to the items under “Product & Service” that you have created from the base.
- If you click on the view button of components, you can go through the description of that component.
- Additionally you can also have a deep look at the PMs, Parts, Suppliers, Log time, You can also create new PMs, Parts, Suppliers, Log times whenever you want.
- In the PMS section, you can create new PMS tasks or assign existing ones. You can also view and delete them.In the supplier section, you can create or assign suppliers, and view and delete them.
- You can create log time for a work order by adding hours and minutes, entering the date and description, and selecting a user. This log time can be edited or deleted at any time.

- **UI Screenshot:** `cmms-dash7.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash7.webp))

- **UI Screenshot:** `cmms-dash8.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash8.webp))

- **UI Screenshot:** `cmms-dash9.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash9.webp))

#### 5. PMS (Preventive Maintenance Scheduling)

- The PMS tab allows you to schedule preventive maintenance by entering all the required data such as name,select location, select parts, enter tags and description.
- If you click on the view button, you can have a look and create the parts, invoice, and log time easily.
- In the parts section, you can create new parts or associate existing ones, as well as view and delete them. In the Invoice section, you can create invoices with details such as the cost, description, and receipt upload. You can also edit, and delete invoices.You can create log time for a work order by adding hours and minutes, entering the date and description, and selecting a user. This log time can be edited or deleted at any time.

- **UI Screenshot:** `cmms-dash10.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash10.webp))

#### 6. Supplier Management

- Within the Suppliers section, you can view a list of your current Suppliers and easily add new ones to the system whenever your network expands.
- You can create suppliers by adding all necessary details such as name, location, contact number, email, address, and a profile image.
- Upon clicking on the create button, you can have a complete overview of that supplier, you can also create and view the parts, components, and pos easily.
- In the parts section, you can create new parts or associate existing ones, as well as view and delete them. In the component section, you can create new components or associate existing ones, as well as delete them. In the pos section, you can create new pos, as well as edit and delete them.

- **UI Screenshot:** `cmms-dash11.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash11.webp))

#### 7. POS (Point of Sales) Tracking

- The POS page displays a list of all your sales points or records, which you can view and manage in real time.
- You can select the parts added from the base, and also select the suppliers, users and location from the dropdown and enter purchase order date and expected delivery date.
- If you click on the edit button, you can create new items within the POS section with the help of the create button at the top of the item column.

- **UI Screenshot:** `cmms-dash12.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash12.webp))

- **UI Screenshot:** `cmms-dash13.webp` — cmms dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash13.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (13 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated with 11 product visuals and 13 documentation screenshots (enhanced in v8.3 for responsive/RTL viewing), the CMMS UI features a location-switched main dashboard with four summary KPI cards, a line chart, and a prominent QR/Copy Link welcome card. Separate Admin and User dashboards cleanly isolate requester self-service from deep tabbed detail views inside Work Orders, Components, PMS, and Suppliers.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 1. Dashboard | `cmms-dash1.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash1.webp) |
| 2 | User Dashboard: | `cmms-dash2.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash2.webp) |
| 3 | 2. Location Management | `cmms-dash3.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash3.webp) |
| 4 | 2. Location Management | `cmms-dash4.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash4.webp) |
| 5 | 3. Work Order Tracking | `cmms-dash5.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash5.webp) |
| 6 | 3. Work Order Tracking | `cmms-dash6.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash6.webp) |
| 7 | 4. Component & Part Management | `cmms-dash7.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash7.webp) |
| 8 | 4. Component & Part Management | `cmms-dash8.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash8.webp) |
| 9 | 4. Component & Part Management | `cmms-dash9.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash9.webp) |
| 10 | 5. PMS (Preventive Maintenance Scheduling) | `cmms-dash10.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash10.webp) |
| 11 | 6. Supplier Management | `cmms-dash11.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash11.webp) |
| 12 | 7. POS (Point of Sales) Tracking | `cmms-dash12.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash12.webp) |
| 13 | 7. POS (Point of Sales) Tracking | `cmms-dash13.webp` | cmms dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cmms-dash/cmms-dash13.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 6
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in CMMS Add-on : CMMS Updated
- **v8.1** (August 26th 2026) [Updated]: UI Improvements in CMMS Add-on : CMMS Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : CMMS Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : CMMS Updated
- **v5.4** (November 20th 2024) [Updated]: Add-on : CMMS Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : CMMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Meter-Based & Calendar-Recurrence Auto-Generation for PMS

Upgrade PMS from manually triggered records to a true recurrence scheduler supporting calendar intervals (weekly/monthly/quarterly) and equipment runtime meters (hours/cycles) that automatically spawn Work Orders ahead of due dates.

### 6.2 [Architecture & API] Real-Time Spare Parts Inventory Reservation & Stock Deduction

Synchronize parts attached to Work Orders and received via Maintenance POs with real stock quantities so consuming a part atomically deducts warehouse stock and triggers low-stock reorder alerts.

### 6.3 [UX & UI] Mobile-First Offline Technician Mode with Checklist & Photo Proof

Build an offline-capable mobile checklist view for technicians on plant floors with barcode component scanning, mandatory safety lockout/tagout checkboxes, and before/after photo uploads.

### 6.4 [Master HRMS Integration] Technician Certification Matching & Overtime Labor Sync

Integrate Work Order technician assignments with Master HRMS skills/safety certifications (e.g., HVAC, high-voltage) and push logged Task Completed hours directly into HR timesheets and maintenance shift schedules.

### 6.5 [Security & Compliance] SLA Escalation Rules & OSHA/ISO Maintenance Audit Trail

Add priority-based SLA timers with automatic escalation to plant supervisors and maintain immutable sign-off logs capturing MTBF, MTTR, and regulatory inspection compliance.
