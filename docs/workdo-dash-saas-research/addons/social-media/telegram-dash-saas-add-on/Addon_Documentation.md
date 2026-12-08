# Telegram — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/telegram-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Telegram – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to receive notifications and communicate through Telegram channels. |
| **Official Guide URL** | https://workdo.io/documents/telegram-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Telegram |
| **Documented Sections** | 57 |
| **Documentation Word Count** | 784 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Double Entry, Invoice, Retainer, Contract, Workflow, Telegram, Zoom, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Create, Approve, Reject, Schedule, Convert, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup starts outside Dash SaaS by creating a bot via Telegram BotFather to obtain an HTTP Access Token and retrieving the target user or group ChatID. In Dash SaaS under Settings -> System Settings -> Telegram Settings, the admin flips the Telegram Integration toggle on, inputs the Access Token and Telegram ChatID, and selects which events across the 22 module categories should emit alerts. During daily operations, actions such as approving an HRM leave request, scheduling a Recruitment interview, updating a Rota time, logging a Fleet booking payment, or posting a Double Entry journal entry trigger the Telegram dispatcher, which calls Telegram's sendMessage Bot API endpoint to post instant text alerts into the configured Telegram chat.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Bot via BotFather and Copy ChatID"] --> B["Enable Toggle in System Settings Telegram"]
  B --> C["Save Bot Access Token and ChatID"]
  C --> D["Configure Event Toggles Across 22 Modules"]
  D --> E["ERP or HRM Action Occurs in Workspace"]
  E --> F["Check Active Toggle and Format Alert Text"]
  F --> G["POST Telegram Bot API sendMessage"]
  G --> H["Alert Appears in Target Telegram Chat"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Bot Integration Activation | Admin enables the Telegram Integration toggle and enters Bot Access Token and Telegram ChatID | Stores bot credentials and target destination ID in tenant settings and activates the Telegram notification channel | Renders saved confirmation and exposes the 22-module notification preference grid |
| HRM & Rotas Event Notification | HR Manager generates a New Monthly Payslip, approves/rejects Leave, or modifies a Rota shift time | Event listener verifies the corresponding HRM or Rotas toggle is enabled and formats summary text with employee/shift details | Posts an instant alert message via the Telegram Bot into the configured ChatID |
| Recruitment Pipeline Alert | Recruiter logs a New Job Application, schedules an Interview, or triggers Convert To Employee | Recruitment hook constructs a bot payload containing candidate and stage transition metadata | Sends real-time hiring progression update to the Telegram channel so hiring stakeholders stay aligned |
| Financial & Operations Broadcast | Accountant posts a New Journal Entry, Commission Receipt, Retainer Payment, or Sales Invoice update | Financial event observer evaluates active toggles and dispatches an HTTPS request to Telegram Bot API sendMessage | Delivers structured confirmation message inside Telegram immediately upon record save |
| Bot Permission or ChatID Mismatch | An enabled event executes when the bot has been removed from the target group or the ChatID is malformed | Telegram Bot API returns HTTP 400/403 (chat not found or bot blocked); dispatcher handles the exception non-blockingly | Core Dash SaaS transaction completes without interruption, while the alert fails to appear in Telegram |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Telegram Notification is a versatile Add-On that seamlessly integrates Telegram into your existing applications and services. It empowers you with real-time notifications for a variety of critical events, including task assignments, invoice updates, user registrations, and revenue changes. Setting up this Add-On is straightforward, allowing you to configure your Telegram credentials easily. Once connected, you have full control over notification preferences, ensuring you receive updates when and how you want.

### How To Install the Add-On?

To Set Up the Telegram Add-On you can follow this link: Setup Add-On.

### How to use the Telegram Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Telegram Settings.
- Over there, once you enable the Telegram Integration toggle, you will be asked for the access token and telegram ChatID.
- To get the access token and telegram ChatID, follow this link: https://docs.tracardi.com/qa/how_can_i_get_telegram_bot/ https://core.telegram.org/bots/api#authorizing-your-bot

- Customize your notification preferences, enabling or disabling notifications for various Add-On as needed.

- **UI Screenshot:** `telegram-dash1.webp` — telegram dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telegram-dash/telegram-dash1.webp))

- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `telegram-dash2.webp` — telegram dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telegram-dash/telegram-dash2.webp))

- For example, if you enable the create user setting from General, then the notification via Telegram will be sent to that particular user when the user is created.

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
> **Visual UX Review:** Backed by 7 product screenshots and 2 documentation images, the interface sits inside System Settings as a compact credential card containing a master enable switch, Access Token input, ChatID input, and external BotFather instructions. Below the credential form sits a tabbed or accordion-grouped matrix of event toggles organized across 22 add-on headings. Because only a single ChatID field exists at workspace level, there is no UI for mapping different modules to separate Telegram channels or per-employee personal ChatIDs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Telegram Add-On? | `telegram-dash1.webp` | telegram dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telegram-dash/telegram-dash1.webp) |
| 2 | How to use the Telegram Add-On? | `telegram-dash2.webp` | telegram dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telegram-dash/telegram-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 3
- **v7.6** (May 29th 2026) [Updated]: Add-on : Telegram Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Telegram Updated
- **v1.3** (Jun 30th 2023) [Added]: Add-on : Telegram Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Multi-Channel Routing & Per-User Telegram Account Linking

Replace the single workspace-wide ChatID with department-level channel routing (e.g., Finance alerts to Finance group, CMMS work orders to Maintenance group) plus a /start deep-link token onboarding flow that links individual employees' personal Telegram ChatIDs so confidential HRM payslips and leave decisions never leak into a shared group chat.

### 6.2 [Workflow & Automation] Interactive Inline Keyboard Approvals via Bot Webhooks

Upgrade from one-way sendMessage broadcasts to bidirectional Telegram webhooks with inline Approve/Reject callback buttons, enabling managers to approve leave requests, rota swaps, or expense claims directly inside Telegram with signed state verification.

### 6.3 [Security & Compliance] PII Redaction & Sensitive Payload Guardrails

Prevent sensitive compensation figures (New Monthly Payslip, Commission Receipt, Double Entry journals) from being broadcast in cleartext to multi-member Telegram groups by adding per-event privacy masks and mandatory deep-link-only notifications that require authenticated Master HRMS login to view amounts.

### 6.4 [UX & UI] MarkdownV2 Template Designer & Live Test Ping

Add a Send Test Message button next to the Bot Token and ChatID inputs to verify bot membership immediately during setup, paired with a rich MarkdownV2 template builder supporting deep links back to the exact ERP/HRMS record.

### 6.5 [Master HRMS Integration] Field-Staff Daily Attendance & Shift Digest Bot

Integrate Telegram into Master HRMS as a lightweight mobile companion for deskless teams—delivering morning shift schedules from Rotas, one-tap availability check-ins, and instant interview panel reminders with calendar attachments.
