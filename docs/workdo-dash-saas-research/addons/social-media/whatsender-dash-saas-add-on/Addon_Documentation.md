# Whatsender — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/whatsender-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Whatsender – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Whatsender integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/whatsender-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Whatsender |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 343 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, Taskly, Sales, Invoice, Contract, WhatsApp, Zoom, Appointment |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by registering an account on the external Whatsender platform, linking a WhatsApp device/number there, and generating an API Key. Inside WorkDo Dash SaaS, administrators must ensure user phone numbers are populated during user creation (an explicit documented prerequisite), then open Settings -> System Settings -> Whatsender, enter the Whatsender API Key, and toggle on the desired notification triggers across connected modules such as Account, Lead, HRM, Taskly, and Appointment. Whenever an enabled event occurs—like a new Taskly task assignment, appointment reminder, invoice update, or HRM alert—Dash SaaS invokes Whatsender's REST API using the stored API Key to deliver the WhatsApp message to the target user's mobile phone.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Generate Whatsender API Key and Save User Phones"] --> B["Enter API Key in System Settings Whatsender"]
  B --> C["Enable Desired Module Notification Toggles"]
  C --> D["ERP or Taskly Event Triggers in Dash SaaS"]
  D --> E{"Recipient Phone Present"}
  E -->|"No"| F["Skip WhatsApp Dispatch"]
  E -->|"Yes"| G["POST Message Payload to Whatsender API"]
  G --> H["WhatsApp Alert Reaches Recipient Phone"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Whatsender API Key Binding | Admin enters the Whatsender API Key under Settings -> System Settings -> Whatsender and saves | Stores the third-party gateway API key in tenant configuration and enables Whatsender outbound listeners | Confirms saved configuration and activates per-module notification toggles |
| User Creation Phone Prerequisite | Admin creates a new user with a mobile phone number populated in the user profile | Persists the phone number attribute that Whatsender listeners query as the destination WhatsApp target | User becomes eligible to receive automated Whatsender alerts across enabled modules |
| Taskly & Operational Event Trigger | Manager assigns a Taskly task, schedules a Zoom/Appointment, or issues a Contract/Invoice update | Event observer validates the Whatsender toggle, retrieves recipient phone number, and sends an authenticated POST to Whatsender's send endpoint | Recipient receives an instant WhatsApp alert even when logged out of Dash SaaS |
| Missing Phone Number or Disconnected Device Session | Enabled event fires for a user lacking a phone number, or the linked WhatsApp device session inside Whatsender has disconnected | Dispatcher either short-circuits on empty phone or receives a 4xx/5xx gateway error from Whatsender without interrupting the Dash database write | ERP action succeeds normally while the WhatsApp message fails silently until phone metadata or Whatsender device link is restored |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Whatsender Add-On allows you to send real-time WhatsApp notifications to users for important updates and actions. It helps you share alerts like task assignments, invoice updates, or system activities directly through WhatsApp, making sure users stay informed even when they’re not using the main platform. You can connect this Add-On with other features so messages are sent automatically when something important happens. This makes communication faster, keeps everyone in the loop, and helps improve response times.

### How To Install The Add-On ?

To set up the WhatSender Add-On follow this link: Setup Add-On.

> [!NOTE]
> Note: You need to add your phone number while creating the user to have access to the WhatSender Add-On.

### How To Use The WhatSender Add-On ?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Whatsender.
- On that page, you have to enter the Whatsender API Key, with the help of which you can send messages via WhatSender.
- You will need to create an account in Whatsender, before you generate the API Key. Once you create an account, you can easily generate the API Key.
- To generate the API key, you can follow these steps:
- Step 1: Create an Account Step 2: Set Up a Device (Connect WhatsApp) Step 3: Get Your API Token
- After you do this, you get a chance to choose the notifications settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language wise, for example, if you want to change the message for new user notifications, you can do it here.
- For example: If you enable the create user setting from General, then the notification via Whatsender will be sent to that particular user when the user is created. General Account CRM HRM Appointment CMMS Contract Recruitment Sales Taskly Training Zoom Meeting Spreadsheet Fix Equipment Visitor Management WordPress (WooCommerce) Agriculture Management Feedback School Institute Management Cleaning Management Property Management Machine Repair Management Hospital Management Form Builder Timesheet Notes Internal Knowledge Innovation Center To Do Documents

- **UI Screenshot:** `whatsender-dash1.webp` — whatsender ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsender-dash/whatsender-dash1.webp))

- **UI Screenshot:** `whatsender-dash2.webp` — whatsender ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsender-dash/whatsender-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product visuals and 2 documentation screenshots, Whatsender employs Dash SaaS's minimal System Settings layout: an API Key input box paired with step-by-step account/key guidance and a categorized matrix of module notification toggles (Account, Lead, HRM, Taskly, Appointment, Sales, Invoice, Contract, Zoom). Because Whatsender relies on a connected WhatsApp session hosted externally, there is no in-app device connection health indicator, QR reconnect modal, or message delivery audit table.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The WhatSender Add-On ? | `whatsender-dash1.webp` | whatsender | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsender-dash/whatsender-dash1.webp) |
| 2 | How To Use The WhatSender Add-On ? | `whatsender-dash2.webp` | whatsender | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsender-dash/whatsender-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.1** (March 21st 2025) [Added]: Add-on : Whatsender Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Official Meta Policy Risk Warning, Rate-Limit Throttling & Anti-Ban Jitter

Unofficial/device-linked WhatsApp relays carry WhatsApp number-ban risk during burst traffic (e.g., batch payroll runs); add configurable per-minute pacing limits, randomized dispatch jitter, and an explicit compliance advisory recommending official Meta Cloud API for regulated HR/PII workloads.

### 6.2 [Architecture & API] Live Device Session Health Check & Failover Adapter

Poll Whatsender's device/session status endpoint periodically so admins see a red Disconnected banner in Dash SaaS when the linked phone drops offline, and allow automatic failover to Email or SMS until reconnected.

### 6.3 [UX & UI] Bulk User Phone Audit & Inline Country-Code Input

Because missing phone numbers silently break delivery for users created without one, provide a Missing Phone Numbers audit badge on the Whatsender settings page listing unreachable employees/users plus an international dial-code selector on the user creation form.

### 6.4 [Workflow & Automation] Customizable Per-Event Message Templates & Test Send

Add editable multilingual message templates with dynamic merge tokens (recipient_name, task_title, due_date) and a Test Message button in Whatsender Settings to confirm API key validity immediately upon setup.

### 6.5 [Master HRMS Integration] Consolidate Under Master HRMS Pluggable WhatsApp Transport Strategy

Rather than maintaining Whatsender as a separate siloed integration with narrower module hooks than WhatsApp (Twilio), expose Whatsender purely as an optional low-cost SMB transport plugin inside Master HRMS's centralized Notification Gateway so all HR workflows (leave, attendance, onboarding, payslips) work uniformly across any WhatsApp provider.
