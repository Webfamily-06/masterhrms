# Discord — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/discord-module-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Discord Module – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Discord integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/discord-module-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Discord |
| **Documented Sections** | 50 |
| **Documentation Word Count** | 653 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Accounting, CRM, POS, Project, Taskly, Sales, Invoice, Retainer, Contract, Webhook, Zoom, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Assign, Approve, Reject, Schedule, Convert, Create |

---

## 2. End-to-End Functional Flow Explanation

Setup begins inside a target Discord server where a server admin opens Channel Settings -> Integrations -> Webhooks, creates a channel webhook, and copies the Discord Webhook URL. Inside WorkDo Dash SaaS under Settings -> System Settings -> Discord, the workspace admin pastes the Discord Webhook URL and switches individual alert toggles on or off across the 22 supported module sections (ranging from Accounting and HRM to LMS, Taskly, Fix Equipment, and WooCommerce). Whenever an enabled business event fires—such as a new LMS course order, a Fix Equipment audit, a Taskly bug/milestone, a WooCommerce product addition, or a Recruitment interview schedule—Dash SaaS POSTs an automated notification payload to the Discord Webhook URL so team members see it immediately in their Discord channel.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Channel Webhook in Discord Server"] --> B["Save Discord Webhook URL in System Settings"]
  B --> C["Configure Event Toggles Across 22 Modules"]
  C --> D["Event Fires in HRM Taskly LMS or ERP"]
  D --> E{"Discord Toggle Enabled"}
  E -->|"No"| F["Skip Channel Broadcast"]
  E -->|"Yes"| G["POST Notification Payload to Discord Webhook"]
  G --> H["Alert Renders Inside Target Discord Channel"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Discord Webhook Configuration | Admin enters the Discord Webhook URL under System Settings -> Discord and saves | Validates and stores the Discord webhook endpoint in workspace settings and activates Discord notification observers | Confirms configuration saved and displays the 22-module event toggle grid |
| LMS, WooCommerce & Content Event Broadcast | User creates a New Course, New Course Order, New Blog, New Portfolio, New Spreadsheet, or WooCommerce New Product | Event listener verifies active toggle and POSTs structured message content to the configured Discord Webhook URL | Instant alert appears in the Discord server channel keeping creators, educators, and merchandisers synced |
| Taskly & Fix Equipment Operations Alert | Staff logs a Taskly Bug/Milestone, CMMS Work Order, or Fix Equipment Asset/Audit/Component | Formats operational record details and transmits to Discord via HTTPS POST | Engineering and asset-management teams see live status notifications in Discord without refreshing Dash SaaS |
| HRM & Recruitment Notification | HR publishes a New Job Posting, schedules an Interview, approves Leave, or generates a Monthly Payslip | Triggered HR observer formats summary alert text and sends it to the single workspace Discord Webhook URL | Notification posts immediately into the configured Discord channel |
| Discord Rate Limit or Deleted Webhook Handling | High-volume event burst hits Discord's webhook rate limit (HTTP 429) or the channel webhook was deleted (HTTP 404) | HTTP dispatcher traps the non-2xx response cleanly without rolling back the originating ERP database transaction | Primary Dash SaaS operation succeeds while the Discord alert is dropped without retry feedback in the UI |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Discord Notifications Add-On helps you get instant updates in your Discord channel. It keeps you informed about things like new tasks, invoices, user activity, and more. You can set it up the way you want and connect it with other Add-Ons like New Task Assign and Invoice. This way, your team stays updated and can respond quickly to important changes.

### How To Install The Add-On?

To set up the Discord Add-On, you can follow this link: Setup Add-On.

### How To Use The Discord Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Discord.
- On that page, you have to enter the Discord Webhook URL, with the help of which you can send messages via Discord.
- To generate the Webhook URL, you can follow this link: https://www.svix.com/resources/guides/how-to-make-webhook-discord/
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.

- **UI Screenshot:** `discord-dash1.webp` — discord ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/discord-dash/discord-dash1.webp))

- **UI Screenshot:** `discord-dash2.webp` — discord ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/discord-dash/discord-dash2.webp))

- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `discord-dash3.webp` — discord ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/discord-dash/discord-dash3.webp))

- For example, If you enable the create user setting from General, then the notification via Discord will be sent to that particular user when the user is created.

#### Accounting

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
- New Component
- New Location
- New PMs

#### Contract

- New Contract

#### Fleet

- New Vehicle
- New Booking
- New Maintenance
- New Booking Payment
- New Fuel
- New Insurance

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### LMS

- New Course
- New Course Order
- New Custom Page
- New Blog

#### Recruitment

- New Job Application
- Interview Schedule
- Convert To Employee
- New Job Posting

#### Retainer

- Create Retainer
- New Retainer Payment

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### Support Ticket

- New Ticket
- New Ticket Reply

#### Training

- New Trainer

#### vCard

- New Appointment
- New Contact
- New Business

#### Zoom Meeting

- New Zoom Meeting

#### Taskly

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Commission

- New Commission Plan

#### Portfolio

- New Portfolio

#### Spreadsheet

- New Spreadsheet

#### Fix Equipment

- New Accessories
- New Asset
- New Audit
- New Fix Equipment Component
- New Consumables
- New License
- New Fix Equipment Location
- New Maintenance

#### WordPress (WooCommerce)

- New Product

#### Visitor Management

- New Visitor
- New Visit Purposes

#### Agriculture Management

- New Agriculture Fleet
- New Agriculture Process
- New Agriculture Cycle
- New Agriculture Office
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
- New Tour Booking
- New Tour Booking Payment
- New Tour
- New Tour Inquiry
- New Transport Type

#### School Institute Management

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
- Convert To Model

#### Timesheet

- New Timesheet

#### Assets

- New Asset

#### Performance

- New Performance Indicator
- New Employee Goal

#### Notes

- New Note

#### Financial Goal

- New Financial Goal

#### Internal Knowledge

- New Article
- New Book

#### Innovation Center

- New Creativity
- New Challenge
- New Category

#### To Do

- New To Do
- Complete To Do

#### Documents

- New Document


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product visuals and 3 documentation screenshots, the UI follows Dash SaaS's System Settings notification archetype: a Discord Webhook URL field with an external webhook tutorial link followed by 22 grouped module cards containing per-event toggle switches. Because only a single webhook URL field is provided, all enabled modules—from public LMS orders to sensitive HRM payslips—route into the same Discord channel, and there is no Discord Rich Embed color/thumbnail editor or role-mention (@here / <@&role_id>) configuration.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Discord Add-On? | `discord-dash1.webp` | discord | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/discord-dash/discord-dash1.webp) |
| 2 | How To Use The Discord Add-On? | `discord-dash2.webp` | discord | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/discord-dash/discord-dash2.webp) |
| 3 | How To Use The Discord Add-On? | `discord-dash3.webp` | discord | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/discord-dash/discord-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 20 January 2025 | **Last Update:** 16 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v5.8** (January 28th 2025) [Added]: Add-on : Discord Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Per-Module Multi-Webhook Routing & Discord Forum Thread Support

Allow mapping separate Discord Webhook URLs per module or department (e.g., #hr-private for HRM/Recruitment, #dev-bugs for Taskly, #store-orders for LMS/WooCommerce) and support Discord thread_id parameters so project/ticket alerts stay organized inside dedicated threads.

### 6.2 [UX & UI] Discord Rich Embeds Builder with Custom Bot Identity & Role Mentions

Upgrade plain text posts to native Discord Rich Embeds featuring module-coded accent colors, structured inline fields, direct record URLs, custom webhook username/avatar overrides, and configurable role pings for urgent events like New Bug or Work Order Assigned.

### 6.3 [Security & Compliance] HR Privacy Guardrails & Webhook Token Secret Redaction

Prevent confidential HRM events (New Monthly Payslip, Leave Approve/Reject) from accidentally leaking into community-accessible Discord servers by requiring explicit Private Channel attestation, masking saved Webhook URLs after entry, and flagging 401/404 webhook failures on the admin dashboard.

### 6.4 [Workflow & Automation] Discord Slash-Command Bot & Rate-Limit Aware Queue

Respect Discord's X-RateLimit-Remaining and Retry-After headers via an asynchronous job queue, and optionally pair with a Discord Interactions Bot so remote engineering teams can run /standup, /leave-balance, or /my-tasks directly inside Discord.

### 6.5 [Master HRMS Integration] Remote-First Team Onboarding, Role Sync & Kudos Automations

For remote/distributed tech employers using Master HRMS, connect Discord to automatically provision/revoke Discord server roles upon Convert To Employee and offboarding, announce New Awards and work anniversaries in #general, and post daily team out-of-office digests.
