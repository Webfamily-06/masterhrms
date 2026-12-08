# Webhook — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/webhook-workdo-dash-saas-add-on/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Webhook – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to automate data exchange and connect external services with webhooks. |
| **Official Guide URL** | https://workdo.io/documents/webhook-workdo-dash-saas-add-on/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Webhook |
| **Documented Sections** | 44 |
| **Documentation Word Count** | 1133 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Taskly, Sales, Invoice, Bill, Retainer, Contract, Webhook, Zoom, LMS, Appointment, Lead, Deal |
| **Detected UI Actions** | Create, Schedule, Convert |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by installing the Webhook Add-On and navigating to Settings > System Settings > Webhook Settings. The administrator clicks Add Webhook, selects a target module event from the categorized dropdown (e.g., HRM > New Award, Recruitment > Convert To Employee, or General > New Sales Invoice), picks an HTTP verb (GET, PUT, or POST), and pastes the destination callback URL. During core operations, whenever any user triggers a subscribed module event—such as converting a recruitment candidate into an employee or moving a CRM deal—the platform's event listener resolves all matching active webhook subscriptions and dispatches the entity payload via HTTP to the external endpoint. External systems ingest the payload in real time to drive downstream provisioning, billing sync, or data warehousing.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Admin Opens Settings / Webhook Settings"] --> B["Click Add Webhook and Pick Module Event"]
  B --> C["Select HTTP Method GET PUT POST and Destination URL"]
  C --> D["Persist Webhook Subscription in Workspace Config"]
  D --> E["Domain Event Fires in Subscribed Module"]
  E --> F["Webhook Dispatcher Serializes Entity Payload"]
  F --> G["Execute Outbound HTTP Callback to External Endpoint"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Subscription Configuration | Admin submits the Add Webhook modal with selected Add-On event, HTTP method, and target URL | Validates required module selection, HTTP verb (GET/PUT/POST), and URL format before saving the subscription row scoped to the current workspace | Persists the webhook rule, closes the modal, displays a confirmation toast, and renders the new subscription in the Webhook Settings table |
| HR & Recruitment Lifecycle Trigger | HR manager converts a candidate to an employee or publishes a new HRM announcement/holiday/award | Module controller fires the corresponding Laravel event hook, which queries registered webhooks matching the workspace and event key | Sends an outbound HTTP request containing the newly created employee/award metadata to every registered endpoint URL |
| Financial & CRM Status Mutation | User updates a Sales Invoice status, records a Retainer Payment, or moves a Lead/Deal stage | Event observer packages updated entity attributes and invokes the HTTP client using the configured method | External ERP, accounting ledger, or notification service receives the live status transition payload without polling |
| Vertical Module Dispatch | Operational user creates a CMMS work order, School admission, Cleaning booking, or Machine Repair request | Cross-module listener matches vertical add-on event identifier and executes outbound callback | Downstream field-service or institutional systems stay synchronized with newly logged operational records |
| Subscription Maintenance | Admin edits the callback URL/method or deletes an obsolete webhook entry | Updates or removes the subscription record in system settings storage | Subsequent domain events immediately route to the updated endpoint or stop dispatching altogether |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

A webhook is a powerful mechanism that enables real-time communication between web applications by acting as an HTTP-based callback. When specific events occur in one application, it instantly triggers actions or sends data to another, eliminating the need for constant polling. This event-driven approach allows systems to stay synchronized and respond promptly to changes. Webhooks are widely used for sending notifications, automating tasks, syncing data, integrating third-party services, and enhancing real-time functionality, making them essential for building efficient, connected, and responsive digital ecosystems.

### How To Install The Add-On?

To Set Up the Webhook Add-On, you can follow this link: Setup Add-On.

### How To Use The Webhook Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Webhook Settings.
- To create a new Webhook, click on the “Add Webhook” button.
- First of all, you have to choose the Add-On from the list given.
- Secondly, you have to choose the method between “Get”, “Put”, and “Post”.
- To generate the Webhook URL, you can follow this link: https://documentation.bloomreach.com/content/docs/create-a-webhook
- At last, you have to enter the Webhook URL, and your work will be done.

- **UI Screenshot:** `webhook-dash1.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash1.webp))

Here, I explain to you an example of how to work Webhook Add-On.

First of all, go to System Settings and scroll down until you find Webhook Settings. Then click on Webhook Settings, and here you can see the list of Add-Ons data that are connected to the Webhook Add-On.

You can see one “Create” button right side of this page. Click on this button and you will see a pop-up box.

In this box, you can see the first field, Module. In this module selection box, you can see a list of Add-Ons that can connect to the Webhook Add-On. From this list, I choose Create User under General. Because I want to get the Create User detail using a webhook Call.

Moving forward in this, you can see the Method fields. From this Method Selection box, you can choose the Method to connect Webhook call, like GET or POST.

- The POST Method is the most commonly used in webhooks. It is used to send data (like user info, updates, or notifications) to another server. This is perfect for tasks like creating new records in a connected app.
- The GET Method is used to retrieve data or trigger an action on another server using parameters in the URL. It’s generally used when you only need to notify or fetch something without sending a lot of data. For example, pinging a service or checking a status.

And last field, you can see the URL fields. In this field, you need to enter your Webhook URL on which you want to see the Created User details. Without this URL, you can not get a webhook call. In this URL field, I add my webhook URL to get information about the User.

On the right side of this page, you can also see a toggle switch button. This toggle switch allows you to enable or disable the webhook. When the toggle is green, the webhook is active and will work properly. When you toggle it off, the webhook becomes inactive. You can use this toggle to control whether the webhook is currently active or not in your system.

Here, I copied my webhook URL from one webhook site, and I pasted this URL in my Webhook settings.

- **UI Screenshot:** `webhook-dash2.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash2.webp))

- **UI Screenshot:** `webhook-dash3.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash3.webp))

- **UI Screenshot:** `webhook-dash4.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash4.webp))

- **UI Screenshot:** `webhook-dash5.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash5.webp))

- **UI Screenshot:** `webhook-dash6.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash6.webp))

Once all of these settings are completed successfully, after you create a new user, you can easily get that user’s information on your webhook-connected site.

- **UI Screenshot:** `webhook-dash7.webp` — Webhook Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash7.webp))

> [!NOTE]
> Note: Here is a list of some Add-Ons that we can easily connect to with the Webhook Add-On.

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase Invoice
- New Warehouse

#### Account

- New Customer
- New Vendor
- New Revenue

#### Hrm

- New Award
- New Announcement
- New Holidays
- New Event

#### Recruitment

- New Job Posting
- New Candidate
- Interview Schedule
- Convert To Employee

#### Retainer

- Create Retainer
- New Retainer Payment

#### Training

- New Training
- New Trainer

#### ZoomMeeting

- New Zoom Meeting

#### Taskly

- New Project
- New Milestone
- New Task
- Task Stage Update
- New Task Comment
- New Bug

#### CRM

- New Lead
- New Deal
- Lead Moved
- Deal Moved
- Convert To Deal

#### Contract

- New Contract

#### Sales

- New Quote
- New Sales Order
- New Meeting

#### LMS

- New Course
- New Course Order
- New Custom Page
- New Blog

#### Appointment

- New Appointment
- Appointment Status

#### CMMS

- New Location
- New Workorder
- New Component
- New Pms
- New Supplier
- New Pos
- Work Order Request

#### Spreadsheet

- New Spreadsheet

#### WordPress (WooCommerce)

- New Product
- New Product Category
- New Tax

#### Fix Equipment

- New Asset
- New Accessories
- New Category
- New Component
- New Consumables
- New Depreciation
- New Licence
- New Location
- New Maintenance
- New Manufacturer
- New Pre Defined Kit
- New Status
- New Audit

#### Portfolio

- New Portfolio
- New Portfolio Category

#### Agriculture Management

- New Agriculture Fleet
- New Agriculture Process
- New Agriculture Equipment
- New Agriculture Claim Type
- New Agriculture Cycle
- New Agriculture Department
- New Agriculture Office
- New Agriculture Canal
- New Agriculture Season Type
- New Agriculture Service Product
- New Agriculture Crop
- New Agriculture User
- New Agriculture Cultivation
- New Agriculture Activity
- New Agriculture Service

#### School-Institute Management

- New Employee
- New Addmissions
- New Parents
- New Students
- New Classroom
- New Homework
- New Subject
- New Time Table

#### Cleaning Management

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

#### Machine Repair Management

- New Machine
- New Repair Request

#### Property Management

- New Property
- New Property Units
- New Tenant
- New Property Invoice
- New Property Invoice Payment

#### Hospital Management

- New Specialization
- New Medicine Category
- New Bed Type
- New Ward
- New Hospital Bed
- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine
- New Medical Records

#### Time Tracker

- New Tracker

#### Beverage Management

- New Manufacturing
- New Raw Material
- New Packaging
- New Collection Center
- New Bill of Material
- New Bill Item Material

#### Visitor Management

- New Visitor
- New Visit Reason

#### Courier Management

- New Branch
- New Service Type
- New Tracking Status
- New Package Category
- New Courier
- New Payment

#### Repair Management System

- New Repair Order Request
- New Repair Part
- New Repair Invoice

#### Freight Management System

- New Freight Booking Request
- New Freight Container
- New Freight Customer
- New Freight Price
- New Freight Service
- New Freight Route
- New Freight Invoice
- Update Freight Shipping Order
- Update Freight Shipping Service
- Update Freight Shipping Container

#### ToDo

- New To Do Stage
- New To Do

#### Contract Template

- New Contract Template
- Duplicate Contract Template

#### Innovation Center

- New Challenge Category
- New Creativity Stage
- New Creativity Status
- New Challenges
- New Creativity

#### File Sharing

- New File

#### Internal knowledge (KB)

- New Book
- New Article

#### Garage-Workshop Management

- New Fuel Type
- New Garage Category
- New Garage Vehicle
- New Service
- New Vehicle Brand
- New Vehicle Color
- New Vehicle Type
- New Job Card

#### Beauty Spa Management

- New Beauty Service
- New Beauty Booking
- Update Working Hours

#### Documents

- New Document
- New Document Type

#### Document Template

- New Document Template
- Duplicate Document Template
- Convert Document Template

#### Video Hub

- New Video
- New Video Comment

#### Meeting Hub

- New Meeting
- New Meeting Task
- New Meeting Minute
- New Meeting Note


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 7 documentation screenshots, the interface lives entirely inside System Settings rather than a standalone sidebar workspace. It presents a clean tabular list of registered webhooks with an Add Webhook button opening a compact modal containing three primary inputs (Module/Event dropdown, Method selector, and URL input), alongside standard Edit and Delete row icons. No dedicated delivery log table, payload inspector, or retry console is documented in the current UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Webhook Add-On? | `webhook-dash1.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash1.webp) |
| 2 | How To Use The Webhook Add-On? | `webhook-dash2.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash2.webp) |
| 3 | How To Use The Webhook Add-On? | `webhook-dash3.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash3.webp) |
| 4 | How To Use The Webhook Add-On? | `webhook-dash4.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash4.webp) |
| 5 | How To Use The Webhook Add-On? | `webhook-dash5.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash5.webp) |
| 6 | How To Use The Webhook Add-On? | `webhook-dash6.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash6.webp) |
| 7 | How To Use The Webhook Add-On? | `webhook-dash7.webp` | Webhook Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/webhook-dash/webhook-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 June 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Webhook Add-on : Webhook Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Webhook Updated
- **v1.4** (Jul 11th 2023) [Added]: Add-on : Webhook Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add HMAC-SHA256 Payload Signing and Secret Rotation

Current configuration only accepts a bare callback URL with no cryptographic verification. Add per-webhook signing secrets that emit X-MasterHRMS-Signature and X-MasterHRMS-Timestamp headers, plus SSRF egress filtering blocking RFC1918/metadata IPs.

### 6.2 [Architecture & API] Move Dispatch to Async Queue with Exponential Backoff & Dead-Letter Replay

Synchronous HTTP calls inside request controllers risk slowing UI saves or losing events on downstream 5xx timeouts. Route all webhook deliveries through a background queue worker with idempotency keys, configurable exponential retry, and a Delivery Logs screen with one-click replay.

### 6.3 [UX & UI] Provide Interactive Test-Ping and Custom Header/Payload Mapping

Enhance the Add Webhook modal with a Send Test Event button showing live HTTP status/latency/response body, custom Authorization header inputs, and a JSON field filter so admins can redact sensitive PII before transmission.

### 6.4 [Master HRMS Integration] Expose Fine-Grained Employee Lifecycle Events Beyond Awards and Announcements

WorkDo's HRM webhook catalog omits payroll run completion, leave approval, attendance anomalies, offboarding/termination, and compensation changes. Master HRMS should publish a versioned canonical HR event schema (v1/employee.hired, v1/payroll.finalized, v1/leave.approved) for automated IT/SSO and benefits provisioning.
