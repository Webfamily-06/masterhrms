# WhatsApp (Twilio) — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/whatsapp-twilio-integration-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | WhatsApp Twilio – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to send WhatsApp notifications and messages using Twilio integration. |
| **Official Guide URL** | https://workdo.io/documents/whatsapp-twilio-integration-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Whatsapp |
| **Documented Sections** | 57 |
| **Documentation Word Count** | 822 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Double Entry, Invoice, Retainer, Contract, Workflow, Twilio, WhatsApp, Zoom, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Create, Approve, Reject, Schedule, Convert, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in the Twilio Console where the admin registers a WhatsApp-enabled sender (or Twilio Sandbox for WhatsApp during testing) and copies the Twilio Account SID, Auth Token, and WhatsApp sender number. In Dash SaaS under Settings -> System Settings -> WhatsApp Settings (Twilio), the admin turns on the WhatsApp Integration toggle, populates the three Twilio credentials, and toggles desired event alerts across 22 operational modules. When a tracked ERP event triggers—such as generating a monthly payslip, approving rota leave, scheduling a Zoom meeting, creating a commission receipt, or logging a hotel booking coupon—Dash SaaS calls Twilio's Messages API with whatsapp:+number addressing, and Twilio brokers delivery over WhatsApp to the recipient.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable WhatsApp Sender in Twilio Console"] --> B["Open System Settings WhatsApp Twilio Panel"]
  B --> C["Toggle On and Enter SID Auth Token Sender Number"]
  C --> D["Configure Event Toggles Across 22 Modules"]
  D --> E["ERP or HRM Transaction Executes in Dash"]
  E --> F["Format Payload with whatsapp Prefix Addressing"]
  F --> G["POST to Twilio Programmable Messaging API"]
  G --> H["Twilio Brokers Delivery to Recipient WhatsApp"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Twilio WhatsApp Credential Setup | Admin activates the WhatsApp Integration toggle and saves WhatsApp Twilio SID, Auth Token, and WhatsApp Twilio Number | Stores Twilio-specific WhatsApp credentials separate from standard Twilio SMS settings and enables listener hooks | Confirms saved configuration and reveals the 22-module notification toggle switches |
| Payroll, Leave & Rota Dispatch | HR generates a New Monthly Payslip, approves/rejects Leave, or posts a Rotas Time Change | Checks enabled HRM/Rotas flag, prefixes recipient phone with whatsapp:, and sends API request via Twilio SDK/REST | Employee receives an immediate WhatsApp alert brokered by Twilio detailing the payroll, leave, or shift change |
| Recruitment & Hiring Milestone | Recruiter schedules an Interview or converts an applicant via Convert To Employee | Formats candidate or HR alert payload and transmits via the configured Twilio WhatsApp sender | Candidate or hiring team receives timely WhatsApp notification reducing interview no-shows |
| Commercial, Hotel & Retainer Update | Staff creates a Retainer Payment, Hotel Booking Coupon, Commission Plan, or Sales Invoice | Triggered event observer serializes transaction details and dispatches through Twilio's WhatsApp channel | Customer or sales agent receives real-time confirmation on WhatsApp |
| Unapproved Content Template Rejection | Business-initiated notification fires via Twilio using free-form body text that does not match a pre-approved Twilio WhatsApp Content Template | Twilio rejects the API call with error 63016 (outside freeform window without approved template); listener catches error non-blockingly | ERP action completes cleanly, but the WhatsApp alert is rejected by Twilio until mapped to an approved Content SID |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

WhatsApp Twilio Notifications combine the capabilities of WhatsApp’s popular messaging service with Twilio’s cloud communication platform. This integration offers businesses a seamless way to enhance their customer engagement, support, and communication strategies. By leveraging Twilio’s tools and APIs, companies can send and receive messages on WhatsApp, enabling more effective and personalized interactions with their customers. This integration allows for timely updates and efficient communication, ultimately improving user engagement and the overall customer experience.

### How To Install the Add-On?

To Set Up the WhatsApp(Twilio) Add-On you can follow this link: Setup Add-On.

### How to use the WhatsApp(Twilio) Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find WhatsApp Settings (Twilio).
- On that page, once you enable the WhatsApp Integration toggle then you have to enter the WhatsApp Twilio SID, WhatsApp Twilio Auth Token, and WhatsApp Twilio Number, with the help of which you can send messages via WhatsApp.
- To generate the Token key, you can follow this link: https://www.twilio.com/docs/iam/access-tokens
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.

- **UI Screenshot:** `whatsapp-twillio-dash1.webp` — whatsapp twilio dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-twillio-dash/whatsapp-twillio-dash1.webp))

- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `whatsapp-twillio-dash2.webp` — whatsapp twilio dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-twillio-dash/whatsapp-twillio-dash2.webp))

- For example, if you enable the create user setting from General, then the notification via WhatsApp will be sent to that particular user when the user is created.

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

- RotaLeave Approve/Reject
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
- New Agriculture cycle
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
- Request convert to invoice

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

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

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
> **Visual UX Review:** Backed by 7 product visuals and 2 documentation screenshots, the UI mirrors Dash SaaS's standardized System Settings notification pattern: an enable switch, three Twilio credential fields (SID, Auth Token, WhatsApp Twilio Number), an IAM docs link, and 22 grouped module sections of individual event toggles. There is no UI screen for Twilio Content Template Builder SIDs, sandbox opt-in QR codes, or webhook delivery diagnostics.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the WhatsApp(Twilio) Add-On? | `whatsapp-twillio-dash1.webp` | whatsapp twilio dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-twillio-dash/whatsapp-twillio-dash1.webp) |
| 2 | How to use the WhatsApp(Twilio) Add-On? | `whatsapp-twillio-dash2.webp` | whatsapp twilio dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-twillio-dash/whatsapp-twillio-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 August 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.6** (May 29th 2026) [Updated]: Add-on : WhatsApp (Twilio) Updated
- **v2.2** (August 18th 2023) [Added]: Add-on : Whatsapp(Twilio) Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Twilio Content API (ContentSid) & Variable Binding Support

Twilio has deprecated legacy body-matched WhatsApp templates in favor of the Content Template Builder API; add a ContentSid mapping table per ERP event that passes structured ContentVariables JSON so outbound WhatsApp alerts pass Meta/Twilio enforcement reliably.

### 6.2 [Workflow & Automation] Automatic WhatsApp-to-Twilio-SMS Failover

Because both channels run on the same Twilio account, add a smart fallback engine that monitors Twilio delivery callbacks (e.g., error 63003 recipient not on WhatsApp) and automatically re-sends critical alerts like shift changes or payslip PINs via standard Twilio SMS.

### 6.3 [Security & Compliance] Restricted Twilio API Keys Instead of Master Account Auth Token

Support scoped Twilio API Key SID + Secret authentication (rather than storing the master Account Auth Token) with automated credential rotation reminders and masked display in System Settings.

### 6.4 [UX & UI] Built-In Twilio WhatsApp Sandbox Tester & Delivery Ledger

Provide a dedicated Test Mode / Sandbox configuration banner with a one-click Test Dispatch tool and a filterable Twilio Message SID log showing sent, delivered, read, and failed error codes (such as 63016) directly in the admin console.

### 6.5 [Master HRMS Integration] Unified Notification Orchestrator Abstracting Meta Direct vs Twilio WhatsApp

In Master HRMS, avoid maintaining separate duplicate notification modules for WhatsApp API, WhatsApp (Twilio), and Whatsender; build a single provider-agnostic Notification Orchestrator where tenants select their preferred WhatsApp transport adapter while sharing one unified HRM event catalog, template library, and employee preference center.
