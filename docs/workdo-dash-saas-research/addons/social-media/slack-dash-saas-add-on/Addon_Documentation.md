# Slack — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/slack-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Slack – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to receive notifications and streamline team communication with Slack. |
| **Official Guide URL** | https://workdo.io/documents/slack-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Slack |
| **Documented Sections** | 58 |
| **Documentation Word Count** | 785 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Double Entry, Invoice, Retainer, Contract, Webhook, Workflow, Slack, Zoom, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Assign, Create, Approve, Reject, Schedule, Convert |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Slack's App Directory where the administrator creates an app, enables Incoming Webhooks, binds it to a target Slack channel, and copies the generated Webhook URL. Inside WorkDo Dash SaaS under Settings -> System Settings -> Slack Settings, the admin activates the Slack Integration toggle, pastes the Slack Webhook URL, and configures individual notification toggles across the 22 documented add-on categories (notably including ProductService alongside HRM, CRM, Project, and Double Entry). Whenever an enabled action takes place in Dash SaaS—such as creating a new user, updating an invoice status, assigning a task, approving rota leave, or converting a candidate to an employee—the backend dispatches a JSON payload via HTTP POST to the Slack Webhook URL, posting an immediate alert into the linked Slack channel.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Slack Incoming Webhook for Channel"] --> B["Enable Toggle and Save Webhook URL in Settings"]
  B --> C["Configure Event Alerts Across 22 Modules"]
  C --> D["User Performs Tracked Action in Dash SaaS"]
  D --> E{"Slack Toggle Active for Event"}
  E -->|"No"| F["Skip Channel Broadcast"]
  E -->|"Yes"| G["POST JSON Payload to Slack Webhook URL"]
  G --> H["Real-Time Alert Renders in Slack Channel"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Webhook Registration | Admin enables Slack Integration toggle, pastes the Slack Webhook URL, and clicks Save | Validates and stores the webhook endpoint URL in workspace settings and enables Slack event observers | Saves configuration and renders the 22-module event toggle matrix ready for customization |
| Product, Sales & Accounting Activity | Team member creates a New ProductService, New Sales Order, New Revenue, or New Journal Entry | Module event listener serializes key record attributes into a Slack webhook JSON text payload and executes an outbound HTTPS POST | Notification message immediately appears in the bound Slack channel for finance and commercial visibility |
| Project & Task Delivery Update | Project manager creates a New Project, New Task, New Bug, or New Milestone | Evaluates active Project notification toggle and pushes formatted alert payload to Slack | Delivery team sees real-time ticket/milestone updates inside their collaboration channel without polling Dash SaaS |
| HRM, Recruitment & Rotas Event | HR generates a New Monthly Payslip, approves Leave, schedules an Interview, or converts a candidate to an Employee | Dispatches an automated Slack webhook message containing the event summary | Alerts the configured Slack channel instantly, keeping HR/operations leaders informed (though single-channel routing poses privacy considerations) |
| Revoked Webhook or Slack Rate Limit | An event fires after the Slack app webhook is revoked (HTTP 404/410) or burst activity hits Slack's 1 msg/sec webhook ceiling (HTTP 429) | HTTP client captures the non-200 response without aborting the parent Dash SaaS database commit | ERP action succeeds normally, but the Slack notification is dropped unless surfaced in server logs |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Slack notifications are vital for real-time communication and keeping users informed efficiently. They provide instant updates on tasks, invoices, users, and more. With customization options and integration with Add-Ons like New Task Assign and Invoice, Slack ensures teams stay well-informed and productive.

### How To Install the Add-On?

To Set Up the Slack Add-On you can follow this link: Setup Add-On.

### How to use the Slack Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Slack Settings.
- On that page, once you enable the Slack Integration toggle you have to enter the Slack Webhook URL, with the help of which you can send messages via Slack.
- To generate theWebhook URL, you can follow this link: https://api.slack.com/messaging/webhooks
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.
- For example, if you enable the create user setting from General, then the notification via Slack will be sent to that particular user when the user is created.

- **UI Screenshot:** `slack-dash1.webp` — slack dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/slack-dash/slack-dash1.webp))

- **UI Screenshot:** `slack-dash2.webp` — slack dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/slack-dash/slack-dash2.webp))

#### General

- Create User
- New Invoice
- Invoice Status Updated
- New Proposal
- Proposal Status Updated
- Bank Transfer Payment Status Updated

#### ProductService

- New ProductService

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
- Request a conversion to an invoice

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
> **Visual UX Review:** Documented across 7 product images and 2 documentation screenshots, the Slack Add-On is embedded inside System Settings as a streamlined configuration pane featuring an activation switch, a single Webhook URL input with Slack API documentation link, and a multi-module grid of event switches covering 22 domains. Because Incoming Webhooks are bound to one fixed channel per URL, the UI has no channel selector dropdown, Slack Block Kit card previewer, or per-department webhook routing table.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Slack Add-On? | `slack-dash1.webp` | slack dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/slack-dash/slack-dash1.webp) |
| 2 | How to use the Slack Add-On? | `slack-dash2.webp` | slack dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/slack-dash/slack-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 5
- **v7.6** (May 29th 2026) [Updated]: Add-on : Slack Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Slack Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : Slack Updated
- **v5.8** (January 28th 2025) [Updated]: Add-on : Slack Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : Slack Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Migrate from Single Incoming Webhook to Slack OAuth Bot App & Multi-Channel Routing

Replace the single static Webhook URL with a Slack OAuth 2.0 Bot (chat:write, users:read.email) so admins can map each ERP/HRMS module to distinct channels (sales-wins, hr-hiring, it-tickets) and send private Slack DMs to individual assignees by matching corporate emails.

### 6.2 [UX & UI] Rich Slack Block Kit Cards with Direct Record Deep-Links

Upgrade plain-text webhook alerts to structured Slack Block Kit cards showing color-coded severity strips, key metadata fields (amount, assignee, due date), and an Open in Master HRMS deep-link button.

### 6.3 [Workflow & Automation] Interactive Slack Modals & Slash Commands for Approvals

Implement Slack Interactivity endpoints and /hrms slash commands so managers can click Approve/Reject on leave requests, timesheets, or purchase orders directly inside Slack and trigger real-time state updates with threaded confirmation messages.

### 6.4 [Security & Compliance] Confidential HR Event Segregation & Webhook URL Secret Masking

Mask stored Slack Webhook URLs in the settings UI (since webhook URLs act as bearer secrets), rotate/validate endpoints with a Send Test Alert check, and block sensitive personal HR events like New Monthly Payslip from being bound to public Slack channels.

### 6.5 [Master HRMS Integration] Automated Who-Is-Out Daily Standup & Employee Recognition Channel

Leverage Slack inside Master HRMS to post automated daily team absence/leave summaries from Approved Leaves & Rotas, celebrate New Awards and work anniversaries in a kudos channel, and sync Slack status icons (On Leave, In Meeting) automatically with HRMS leave calendars.
