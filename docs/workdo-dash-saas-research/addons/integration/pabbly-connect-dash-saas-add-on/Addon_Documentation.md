# Pabbly Connect — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/pabbly-conncet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Pabbly Connect – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to automate workflows and connect apps with Pabbly Connect in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/pabbly-conncet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PabblyConnect |
| **Documented Sections** | 64 |
| **Documentation Word Count** | 1382 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Taskly, Sales, Inventory, Invoice, Bill, Retainer, Contract, Webhook, Zoom, LMS, Support Ticket, Appointment, Lead, Deal |
| **Detected UI Actions** | Create, Schedule, Convert, Assign, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Pabbly Connect by creating a new workflow with the Webhook by Pabbly trigger to obtain a unique capture URL. Inside WorkDo Dash SaaS, the administrator goes to Settings > System Settings > Pabbly Connect, clicks Create, selects a module event from the dropdown (such as HRM > New Monthly Payslip, Fleet > New Booking, or Support Ticket > New Ticket), selects GET/PUT/POST, and enters the Pabbly Connect webhook URL. During live operations, whenever the selected module action completes, WorkDo dispatches the record payload to Pabbly Connect, triggering configured downstream routers, filters, and third-party app updates in real time.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Webhook Trigger in Pabbly Connect"] --> B["Copy Pabbly Capture URL"]
  B --> C["Open Settings / Pabbly Connect and Click Create"]
  C --> D["Choose Add-On Event HTTP Verb and Paste URL"]
  D --> E["Operational Event Fires e.g. Payslip Ticket or Fleet"]
  E --> F["Dispatch HTTP Payload to Pabbly Connect"]
  F --> G["Pabbly Routes and Syncs Across 1000+ External Apps"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Pabbly Trigger Creation | Admin clicks Create under Settings > Pabbly Connect, selects module event and method (GET/PUT/POST), pastes URL, and saves | Validates form inputs and persists the event-to-Pabbly webhook record for the workspace | Displays the saved Pabbly Connect trigger in the settings table ready for event capture |
| Payroll & Commission Dispatch | HR generates a New Monthly Payslip or finance creates a New Commission Receipt | Event listener serializes payslip/commission attributes and transmits them to the configured Pabbly webhook URL | Pabbly Connect receives the payload and can archive records to Google Drive/Sheets or notify recipients via WhatsApp/email |
| Support & Fleet Operations Dispatch | Customer opens a Support Ticket/Reply or dispatcher records a Fleet Driver/Booking/Payment | Matches active Pabbly Connect subscription and issues an outbound HTTP callback | External helpdesk escalations, fleet accounting sheets, or SMS/Telegram alerts fire automatically |
| LMS & vCard Event Dispatch | Learner places a New Chapter Order in LMS or visitor books a vCard Appointment | Triggers outbound payload delivery containing order/appointment details | Downstream Pabbly router updates e-commerce CRM records and calendar invites without manual entry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Pabbly Connect is your go-to solution for streamlining business processes through seamless integration with over 1000 applications. Whether you’re managing data in Google Sheets or running an online store on Shopify, Pabbly Connect empowers you to effortlessly connect and automate workflows with its intuitive interface. With features like scheduled workflows, advanced routing logic, automated data extraction, and data iteration, Pabbly Connect offers endless possibilities for optimizing your operations and driving efficiency. Say goodbye to manual tasks and hello to streamlined processes and real-time data synchronization with this powerful no-code automation solution.

### How To Install The Add-On?

To Set Up the Pabbly Connect Add-On, you can follow this link: Setup Add-On.

### How To Use The Pabbly Connect Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Pabbly Connect.
- To create a new Pabbly Connect, click on the “create” button.
- First of all, you have to choose the Add-On from the list given.
- Secondly, you have to choose the method between “Get”, “Put”, and “Post”.
- To generate the Pabbly Webhook URL, you can follow this link: https://docs.swipepages.com/en/articles/4786403-integrating-with-pabbly-connect
- At last, you have to enter the Pabbly Webhook URL, and your work will be done.
- You can also easily make workflows in Pabbly and connect them with webhooks on the official website of Pabbly.

- **UI Screenshot:** `pabbly-connect-dash1.webp` — pabbly-connect ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash1.webp))

Here, I explain to you an example of how to work the Pabbly Connect Add-On.

First of all, go to System Settings and scroll down until you find Pabbly Connect Settings. Then click on Pabbly Connect Settings, and here you can see the list of Add-Ons data that are connected to the Pabbly Connect Add-On.

You can see one “Create” button right side of this page. Click on this button and you will see a pop-up box.

In this box, you can see the first field, Module. In this module selection box, you can see a list of Add-Ons that can connect to the Pabbly Connect Add-On. From this list, I choose Create User under General. Because I want to get the Create User detail using a Pabbly Connect Webhook Call.

Moving forward in this, you can see the Method fields. From this Method Selection box, you can choose the Method to connect the Pabbly Webhook call, like GET or POST.

- The POST Method is the most commonly used in Pabbly Connect. It is used to send data (like user info, updates, or notifications) to another server. This is perfect for tasks like creating new records in a connected app.
- The GET Method is used to retrieve data or trigger an action on another server using parameters in the URL. It’s generally used when you only need to notify or fetch something without sending a lot of data. For example, pinging a service or checking a status.

And last field, you can see the URL fields. In this field, you need to enter your Pabbly Webhook URL on which you want to see the Created User details. Without this URL, you can not get a Pabbly Connect call. In this URL field, I add my Pabbly webhook URL to get information about the User.

Here, I copied my Pabbly webhook URL from one Pabbly Connect site, and I pasted this URL in my Pabbly Connect settings.

- **UI Screenshot:** `pabbly-connect-dash2.webp` — pabbly-connect ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash2.webp))

- **UI Screenshot:** `pabbly-connect-dash3.webp` — pabbly-connect ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash3.webp))

- **UI Screenshot:** `pabbly-connect-dash4.webp` — pabbly-connect ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash4.webp))

- **UI Screenshot:** `pabbly-connect-dash5.webp` — pabbly-connect ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash5.webp))

> [!NOTE]
> Note: Here is a list of some Add-Ons that we can easily connect to with the Pabbly Connect Add-On.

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

#### HRM

- New Award
- New Announcement
- New Holidays
- New Monthly Payslip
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

#### Support Ticket

- New Ticket
- New Ticket Reply

#### Zoom Meeting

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

#### ProductService

- New Product

#### LMS

- New Course
- New Chapter Order
- New Custom Page
- New Blog

#### vCard

- New Appointment
- New Contact
- New Business

#### CMMS

- New Location
- New Workorder
- New Component
- New Pms
- New Supplier
- New Pos
- Work Order Request

#### Appointment

- New Appointment
- Appointment Status

#### Feedback

- New Template
- New Rating

#### Fleet

- New Driver
- New Vehicle
- New Booking
- New Fleet Payment
- New Insurance
- New Maintenance
- New Fuel

#### Commission

- New Commission Plan
- New Commission Receipt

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
- New Agriculture Season
- New Agriculture Season Type
- New Agriculture Service Product
- New Agriculture Crop
- New Agriculture User
- New Agriculture Cultivation
- Assign Cultivation Activity
- New Agriculture Services

#### Tour & Travel Management

- New Season
- New Tour Booking
- New Tour Booking Payment
- New Tour
- New Tour Inquiry
- New Transport Type

#### School-Institute Management

- New Employee
- New Admissions
- New Parents
- New Students
- New Classroom
- New Homework
- New Subject
- New Time Table

#### Waste Management

- New Collection Request
- Update Collection Request
- Update Waste Inspection Status
- Collection Converted To Trip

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

#### Vehicle Inspection Management

- New Inspection Vehicle
- New Vehicle Inspection Request

#### Childcare Management

- New Parent
- New Child
- New Class
- New Activity
- New Child Attendance
- Update Child Care
- New Inquiry
- New Nutrition

#### Consignment Management

- New Consignment
- New Product
- New Purchase Order
- New Sale Order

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

#### Parking Management

- New Parking
- New Slot
- New Slot Type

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

#### Catering Management

- New Customer
- New Menu Selection
- New Event
- New Menu Items

#### Medical Lab Management

- New Test Unit
- New Test Content
- New Lab Test
- New Lab Patient
- New Patient Card
- New Medical Appointment

#### Gym Management

- New Body Part
- New Diet
- New Equipment
- New Exercise
- New GYM Trainer
- New Measurement
- New Membership Plan
- New Skill
- New Workout Plan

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

#### Dairy & Cattle Management

- New Animal
- New Health
- New Breeding
- New Weight
- New Daily Milk Sheet
- New Milk Inventory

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

#### Internal Knowledge (KB)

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

#### Exam

- New Exam Grade
- New Exam Hall
- New Exam Hall Receipt
- New Exam List
- New Exam Time Table
- New Manage Marks

#### Insurance Management

- New Insurance
- New Policy
- New Policy Type
- New Insurance Invoice
- New Insurance Claim
- Accept Insurance Claim
- New Insurance Claim Payment

#### Mobile Service Management

- New Mobile Service
- New Mobile Service Request Accept
- New Mobile Service Request Reject
- New Mobile Service Invoice
- New Mobile Service Tracking Status

#### Documents

- New Document
- New Document Type

#### Document Template

- New Document Template
- Duplicate Document Template
- Convert Document Template

#### Business Process Mapping

- New Business Process Mapping

#### Video Hub

- New Video
- New Video Comment

#### Meeting Hub

- New Meeting
- New Meeting Task
- New Meeting Minute
- New Meeting Note


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 5 product images and 5 documentation screenshots, the UI sits inside System Settings > Pabbly Connect as a streamlined table + creation modal (Add-On selector, HTTP Method selector, Webhook URL field). Its visual footprint is virtually identical to Webhook and Zapier, prioritizing quick configuration over observability—there is no delivery history log, status toggle, or payload preview screen.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Pabbly Connect Add-On? | `pabbly-connect-dash1.webp` | pabbly-connect | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash1.webp) |
| 2 | How To Use The Pabbly Connect Add-On? | `pabbly-connect-dash2.webp` | pabbly-connect | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash2.webp) |
| 3 | How To Use The Pabbly Connect Add-On? | `pabbly-connect-dash3.webp` | pabbly-connect | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash3.webp) |
| 4 | How To Use The Pabbly Connect Add-On? | `pabbly-connect-dash4.webp` | pabbly-connect | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash4.webp) |
| 5 | How To Use The Pabbly Connect Add-On? | `pabbly-connect-dash5.webp` | pabbly-connect | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pabbly-connect-dash/pabbly-connect-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 03 January 2024 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.6** (May 29th 2026) [Updated]: Add-on : Pabbly Connect Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : Pabbly Connect Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Redact Sensitive Payroll Fields and Enforce Consent Before Payslip Webhook Dispatch

Unlike WorkDo's Webhook/Zapier docs, Pabbly Connect exposes HRM New Monthly Payslip events. Sending raw bank account numbers, tax IDs, or net salary details over unauthenticated third-party webhooks creates major GDPR/SOC2 exposure; add field-level PII masking presets and mandatory HMAC/bearer auth.

### 6.2 [UX & UI] Add Per-Rule Active/Inactive Toggle and Pabbly Capture-Response Mode

Unlike WorkDo's Make add-on, Pabbly Connect lacks an Active/Inactive pause toggle, forcing admins to delete rules during maintenance. Add a status switch plus a Capture Test Response button aligned with Pabbly's Waiting for Webhook Response setup step.

### 6.3 [Architecture & API] Unify iPaaS Connectors Behind a Single Outbound Automation Engine with Vendor Presets

Maintaining five near-duplicate webhook add-ons (Webhook, Zapier, n8n, Pabbly Connect, Make) fragments code and causes uneven event coverage (e.g., Payslip & Fleet only in Pabbly). Master HRMS should implement one core Automation Hub with vendor-specific setup presets and consistent event parity.

### 6.4 [Master HRMS Integration] Provide Batch-Safe Payroll & Attendance Trigger Mode

When HR generates monthly payslips for 500 employees at once, firing 500 individual synchronous webhooks can saturate Pabbly task quotas and time out the payroll run. Add a configurable Per-Record vs Batch-Summary trigger option for bulk HR operations.
