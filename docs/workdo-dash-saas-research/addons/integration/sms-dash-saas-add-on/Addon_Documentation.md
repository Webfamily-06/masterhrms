# SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sms-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | SMS Integration – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage SMS integrations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SMS |
| **Documented Sections** | 57 |
| **Documentation Word Count** | 841 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Double Entry, Invoice, Retainer, Contract, Workflow, Twilio, Zoom, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Create, Approve, Reject, Schedule, Convert, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup starts inside Settings > System Settings > SMS, where the administrator flips the SMS Integration toggle on, selects an SMS provider from the gateway dropdown (such as Twilio or AWS SNS), and enters the required API credentials (e.g., Twilio SID/Token). Next, the admin navigates through the Notification Settings tabs to toggle individual module events on or off across HRM, Rotas, Recruitment, Accounting, Sales, CRM, Projects, and Support Tickets. During daily operations, whenever an enabled event executes—such as payroll generating a monthly payslip or a manager approving a rota leave request—the platform resolves the recipient's stored phone number, formats the event message, and submits an API call to the active SMS gateway for mobile delivery.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Admin Opens System Settings / SMS"] --> B["Enable SMS Toggle and Select Gateway Provider"]
  B --> C["Save Provider API Credentials"]
  C --> D["Configure Per-Module Event Notification Toggles"]
  D --> E["Enabled Business Event Triggers e.g. Payslip or Leave"]
  E --> F["Resolve Recipient Mobile Number and Render Alert"]
  F --> G["Dispatch SMS via Selected Gateway API"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Gateway Provider Selection | Admin enables SMS Integration toggle and chooses a gateway (e.g., Twilio or AWS SNS) from the provider dropdown | Dynamically reveals credential input fields tailored to the chosen SMS provider and validates non-empty tokens on save | Stores encrypted/configured gateway credentials and activates the workspace SMS transport layer |
| Notification Matrix Toggle | Admin enables or disables checkboxes/switches for specific events under module tabs (e.g., HRM > Leave Approve/Reject, Rotas > Rotas Time Change) | Persists boolean event flags in workspace notification settings | Immediately updates which domain events will trigger outbound SMS dispatches |
| HRM & Rota Event Firing | HR issues a monthly payslip, approves/rejects leave, or publishes a shift rota update | Checks whether the event flag is active, fetches the target employee's phone number, and invokes the configured provider SDK/API | Delivers an automated SMS alert directly to the employee's mobile phone |
| Commercial & Support Event Firing | User creates an invoice, converts a CRM lead to deal, logs a Double Entry journal, or posts a Support Ticket reply | Evaluates active notification flag and constructs message body with contextual entity identifiers | Sends immediate SMS confirmation to the customer, sales rep, or ticket requestor |
| Missing Credential or Invalid Phone Handling | An enabled event fires when gateway credentials are invalid or recipient lacks a phone number | Gateway API rejects the request or skips dispatch if phone attribute is null | Primary module action completes without blocking, though failed SMS delivery lacks an admin-facing retry log |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Introducing SMS Integration, a groundbreaking feature designed to simplify your communication strategy. With this new addition, notifying individuals via SMS has never been easier. It provides a seamless experience, allowing you to select a category and send messages effortlessly through a range of reliable SMS gateways. Whether you’re sending updates, alerts, or reminders, the platform integrates with industry-leading providers such as AWS, Twilio, Clockwork, Melipayamak, Kavenegar, and SMS Gateway, ensuring your messages are delivered promptly and efficiently.

### How To Install the Add-On?

To Set Up the SMS Add-On you can follow this link: Setup Add-On.

### How to use the SMS Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find SMS.
- On that page, once you enable the SMS Integration toggle, you’ll see a dropdown containing various platform names, allowing you to send messages through services such as AWS NSN, Twilio, Clockwork, Melipayamak, SMS Gateway Me, and Kavenegar. Based on the selected platform, you’ll need to add the corresponding credentials to send messaging.
- To generate the Twilio Id and Token, you can follow this link: https://www.twilio.com/docs/iam/access-tokens
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.

- **UI Screenshot:** `sms-dash1.webp` — sms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sms-dash/sms-dash1.webp))

- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `sms-dash2.webp` — sms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sms-dash/sms-dash2.webp))

- For example, if you enable the create user setting from General, then the notification via sms will be sent to that particular user when the user is created.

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
> **Visual UX Review:** With 7 product images and 2 documentation screenshots, the UI is embedded strictly inside System Settings > SMS rather than a dedicated module menu. It consists of an upper configuration card (Enable toggle, provider dropdown, credential text fields) stacked above a tabbed Notification Settings grid organizing dozens of module events into toggleable switches. Notably, marketing copy contains a copy-paste reference to Slack and documentation misspells AWS SNS as AWS NSN, reflecting rapid template-driven add-on packaging.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the SMS Add-On? | `sms-dash1.webp` | sms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sms-dash/sms-dash1.webp) |
| 2 | How to use the SMS Add-On? | `sms-dash2.webp` | sms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sms-dash/sms-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 March 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.8** (April 3rd 2024) [Added]: Add-on : SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Consolidate 9 Standalone Provider SMS Add-Ons into a Unified Pluggable Messaging Hub

WorkDo sells separate $39 add-ons for Vonage, Plivo, MSG91, Fast2SMS, Telesign, Zita SMS, Africa's Talking, and this SMS hub. In Master HRMS, engineer a single Provider Adapter architecture with automatic regional routing (e.g., MSG91 for +91, Africa's Talking for +254, Twilio/AWS SNS global fallback) and failover failover queues.

### 6.2 [Workflow & Automation] Add Delivery Receipt Webhooks, Quota Throttling, and Quiet-Hours Scheduling

Capture provider DLR callbacks (queued, delivered, undelivered, carrier-blocked), enforce workspace monthly SMS spend caps, and defer non-urgent HR alerts (like shift announcements) outside employee quiet hours.

### 6.3 [Security & Compliance] Implement E.164 Phone Normalization, Opt-Out (STOP) Handling, and DLT/10DLC Registration

Validate and store employee/client phone numbers in strict E.164 format, respect SMS opt-out preferences for TCPA/GDPR compliance, and support DLT template IDs/entity IDs required by Indian and US carriers.

### 6.4 [UX & UI] Add Message Template Editor with Merge Variables and Live Segment Counter

Allow HR admins to customize SMS copy per event using safe placeholders ({{employee_name}}, {{leave_dates}}) with real-time GSM-7/UCS-2 character and multi-part segment cost estimation, plus a Test SMS button.

### 6.5 [Master HRMS Integration] Bind SMS Preferences to Employee Self-Service Notification Profiles

Let employees choose per-category notification channels (Push, Email, SMS, WhatsApp) in their Master HRMS profile while allowing HR to mark compliance-critical alerts (emergency broadcasts, shift cancellations, OTP login) as mandatory SMS.
