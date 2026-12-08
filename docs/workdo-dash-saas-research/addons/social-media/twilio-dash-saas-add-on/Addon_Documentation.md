# Twilio — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/twilio-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Twilio – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to send SMS notifications and manage communication with Twilio. |
| **Official Guide URL** | https://workdo.io/documents/twilio-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Twilio |
| **Documented Sections** | 57 |
| **Documentation Word Count** | 815 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Double Entry, Invoice, Retainer, Contract, Workflow, Twilio, Zoom, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Create, Approve, Reject, Schedule, Convert, Assign |

---

## 2. End-to-End Functional Flow Explanation

Configuration begins in the Twilio Console where the admin obtains an Account SID, Auth Token, Form ID, and an SMS-capable From Phone Number. In WorkDo Dash SaaS under Settings -> System Settings -> Twilio Settings, the admin enables the Twilio Integration toggle, saves those four credentials, and selectively enables event toggles across 22 integrated modules. When an operational action occurs—such as creating a Support Ticket reply, scheduling a Recruitment interview, assigning a CMMS work order, confirming a Fleet booking, or publishing a New Monthly Payslip—the Twilio listener looks up the recipient's phone number and invokes Twilio's REST Messages API to deliver a real-time SMS directly to the recipient's mobile handset.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Provision Twilio Number and Access Credentials"] --> B["Open System Settings Twilio Configuration"]
  B --> C["Enable Toggle and Save SID Token Form ID Number"]
  C --> D["Select Active Event Toggles Across 22 Modules"]
  D --> E["Module Event Triggers in Dash SaaS"]
  E --> F["Extract Recipient Phone and Compose SMS Body"]
  F --> G["Call Twilio Programmable SMS REST API"]
  G --> H["Carrier Delivers SMS to Recipient Handset"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Twilio Gateway Configuration | Admin flips the Twilio Integration toggle ON and submits Account SID, Auth Token, Form ID, and From Phone Number | Persists Twilio credentials in tenant system settings and registers the Twilio SMS channel as active | Displays updated settings confirmation and activates module-level SMS event toggles |
| Customer & Sales Lifecycle Alert | Staff creates a New Quote, New Sales Order, New Sales Invoice Payment, or replies to a Support Ticket | Fires the registered event listener, validates the toggle state, and sends an authenticated POST to Twilio's Messages endpoint from the configured From Number | Customer receives an immediate SMS confirmation or status update on their mobile phone |
| Workforce & Rota Scheduling Alert | Manager publishes a New Rota, changes shift timing (Rotas Time Change), or approves/rejects Leave | Resolves the employee's stored phone number and dispatches a concise SMS text payload via Twilio | Shift worker or employee receives instant offline notification of schedule or leave status updates |
| Asset, Fleet & Field Dispatch Alert | Supervisor creates a Fleet New Maintenance record or assigns a CMMS Work Order | Maps technician/driver contact metadata and triggers Twilio REST API transmission | Field operator receives actionable SMS alert even in low-data industrial or transit areas |
| Carrier Compliance or Number Formatting Error | SMS dispatch attempts to send to a local-format phone number missing country code or unverified destination on a Twilio trial account | Twilio API returns a 21211/21608 error code; exception is trapped to prevent breaking the initiating ERP form submission | ERP record persists normally, while the SMS fails to deliver without an in-app retry queue |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Twilio is a cloud communications platform that empowers developers to integrate communication channels into their applications. It offers APIs for tasks like sending text messages and making phone calls programmatically. Twilio is widely used by businesses to enhance customer engagement and automate communication processes. It also offers tasks like notifying team members of new tasks, informing users about invoices, and tracking revenue changes. Twilio’s flexibility and features make it a valuable tool for creating effective communication solutions.

### How To Install the Add-On?

To Set Up the Twilio Add-On you can follow this link: Setup Add-On.

### How to use the Twilio Add-On ?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Twilio Settings.
- Once you enable the Twilio Integration toggle, on that page, you have to enter the SID, Token, Form ID, and From Phone Number.
- To generate the SID, Tokem, and Form ID, you can follow this link: https://www.twilio.com/docs/iam/access-tokens
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.

- **UI Screenshot:** `twilio-dash1.webp` — twilio dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/twilio-dash/twilio-dash1.webp))

- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `twilio-dash2.webp` — twilio dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/twilio-dash/twilio-dash2.webp))

- For example: if you enable the create user setting from General, then the notification via Twilio will be sent to that particular user when the user is created.

#### General

- Create User
- New Invoice
- Invoice Status Updated
- New Proposal
- Proposal Status Updated
- Bank Transfer Payment Status Updated

#### Account

- New Customer
- New Vendor
- New Revenue

#### Appointment

- New Appointment
- Appointment Status

#### CMMS

- Work Order Request
- New Supplier
- New POs
- Work Order Assigned
- New Part
- New Component
- New Location
- New Pms

#### Contract

- New Contract

#### Fleet

- New Vehicle
- New Booking
- New Maintenance
- New Booking Payment
- New Fuel
- New Insurance

#### Hrm

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Trip
- New Announcement
- New Holidays
- New Company Policy

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Pos

- New Purchase
- New Warehouse

#### Recruitment

- New Job Application
- Interview Schedule
- Convert To Employee
- New Job

#### Retainer

- Retainer create
- New Retainer Payment

#### Rotas

- Rota Leave Approve/Reject
- New Rota
- Rotas Time Change
- New Availabilities
- Cancel Rotas
- Days Off

#### Sales

- New Quote
- New Sales Order
- New Sales Invoice
- New Sales Invoice Payment
- Meeting Assigned

#### Support Ticket

- New Ticket
- New Ticket Reply

#### Project

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Training

- New Trainer

#### vCard

- New Appointment
- New Contact
- New Business
- Business Status Updated

#### Zoom Meeting

- New Zoom Meeting

#### Double Entry

- New Journal Entry

#### Commission

- New Commission Plan
- New Commission Receipt

#### Hotel & Room Management

- New Booking Coupon
- New Room Facility
- New Hotel Customer
- New Hotel Service
- New Room Booking
- New Room
- Change Hotel Theme

#### Workflow

- New Workflow

#### Portfolio

- New Portfolio
- Update Portfolio Status

#### Spreadsheet

- New Spreadsheet

#### Sales Agent

- New Program
- Sales Agent Request sent
- Sales Agent Request Accept
- Sales Agent Request Reject
- New Sales Agent
- New Sales Agent Order
- Update Order Status

#### Fix Equipment

- New Accessories
- New Asset
- New Audit
- New Component
- New Consumables
- New Licence
- New Location
- New Maintenance

#### Visitor Management

- New Visitor
- New Visit Reason

#### WordPress (WooCommerce)

- New Product

#### LMS

- New Course
- New Course Order
- New Custom Page
- New Blog
- New Rating

#### Agriculture Management

- New Agriculture Fleet
- New Agriculture Process
- New Agriculture Cycle
- New Agriculture Office
- New Agriculture Season
- New Agriculture Crop
- Assign Activity Cultivation
- New Agriculture Activity
- New Agriculture Service
- New Agriculture Cultivation

#### Feedback

- New Template
- New Feedback Rating

#### Tour & Travel Management

- New Season
- New Person Detail
- New Tour Booking
- New Tour Booking Payment
- New Tour
- New Tour Detail
- New Tour Inquiry
- New Transport Type

#### Newspaper Distribution Management

- New Newspaper Distribution Center
- New Agent
- New Journalist
- New Journalist Information
- New Advertisement
- New Newspaper

#### School-Institute Management

- New Teacher
- New Admissions
- New Parents
- New Students
- New Homework
- New Subject
- New Time Table

#### Waste Management

- New Collection Request
- Update Waste Inspection Status
- Collection Converted To Trip

#### Laundry Management

- New Laundry Request
- Request Convert to Invoice

#### Cleaning Management

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

#### Property Management

- New Property
- New Property Units
- New Tenant
- New Property Invoice

#### Vehicle Inspection Management

- New Inspection Vehicle
- New Vehicle Inspection Request
- New Inspection List

#### Childcare Management

- New Parent
- New Child
- New Inquiry

#### Consignment Management

- New Consignment
- New Consignment Product
- New Purchase Order
- New Sale Order

#### Time Tracker

- New Tracker

#### Machine Repair Management

- New Machine
- New Repair Request

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

#### Form Builder

- New Form
- New FormField
- Convert To Modal

#### Timesheet

- New Timesheet

#### Assets

- New Asset
- New Asset Defective
- New Asset Distribution
- New Asset Extra

#### Performance

- New Appraisal
- New Goal Tracking
- New Indicator

#### Notes

- New Note

#### Financial Goal

- New Financial Goal

#### Internal Knowledge (KB)

- New Article
- New Book

#### Innovation Center

- New Creativity
- New Challenge
- New Category

#### ToDo

- New To Do
- Complete To Do

#### Documents

- New Document
- Update Status Document


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 7 product images and 2 documentation screenshots (and recently refined in v8.0), the Twilio interface occupies a dedicated System Settings panel featuring a top activation toggle, a 4-field credential form (SID, Token, Form ID, From Phone Number), a Twilio IAM docs reference link, and an extensive categorized grid of toggle switches covering 22 ERP modules. No SMS credit/cost tracker, message segment calculator, or carrier delivery-receipt table is present in the documented UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Twilio Add-On ? | `twilio-dash1.webp` | twilio dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/twilio-dash/twilio-dash1.webp) |
| 2 | How to use the Twilio Add-On ? | `twilio-dash2.webp` | twilio dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/twilio-dash/twilio-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 13 August 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Twilio Add-on : Twilio Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Twilio Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Twilio Updated
- **v1.3** (Jun 30th 2023) [Added]: Add-on : Twilio Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] A2P 10DLC / DLT Regulatory Compliance & STOP Opt-Out Handling

Add support for regional telecom compliance parameters (US A2P 10DLC Messaging Service SIDs, India DLT Entity/Template IDs, Alphanumeric Sender IDs) plus an inbound Twilio webhook handler that automatically processes STOP/UNSUBSCRIBE keywords and suppresses further SMS billing to opted-out numbers.

### 6.2 [Architecture & API] E.164 Phone Normalization, Status Callbacks & Cost Telemetry

Integrate libphonenumber validation at user/contact save time, ingest Twilio StatusCallback webhooks (queued, sent, delivered, undelivered, failed) into a searchable SMS Delivery Log, and track per-tenant segment counts and estimated Twilio spend with budget alert thresholds.

### 6.3 [UX & UI] SMS Character & GSM-7/UCS-2 Segment Counter in Template Editor

Give admins an editable per-event SMS template modal with a live GSM-7 vs Unicode (UCS-2) character and multi-part segment counter so unintentional emojis or verbose strings do not silently triple SMS carrier costs.

### 6.4 [Workflow & Automation] Channel Fallback & Quiet-Hours Scheduling

Allow automated fallback policies (e.g., try push/WhatsApp first and fall back to Twilio SMS only for high-priority alerts or delivery failures) alongside recipient timezone quiet hours for non-urgent notifications like New Award or New Event.

### 6.5 [Master HRMS Integration] SMS-Based MFA OTP, Emergency Broadcast & Deskless Shift Confirmation

Extend Twilio in Master HRMS beyond one-way alerts to power Twilio Verify SMS OTP login for frontline workers without corporate email, urgent workplace safety broadcasts, and two-way SMS shift acceptance (Reply 1 to confirm shift).
