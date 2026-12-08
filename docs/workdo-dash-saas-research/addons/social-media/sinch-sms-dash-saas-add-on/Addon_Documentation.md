# Sinch SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sinchsms-integration-in-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | SinchSMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage SinchSMS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/sinchsms-integration-in-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SinchSMS |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 296 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, CRM, Project, Sales, Contract, Zoom, Appointment |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on the Sinch Customer Dashboard where the admin creates an SMS Service API to obtain a Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number. Inside Dash SaaS, admins first ensure target users have mobile phone numbers recorded upon user creation, then navigate to Settings -> System Settings -> Sinch SMS, input the Service Plan ID, API Token, and Sender Number, enable desired event notification toggles across supported modules (General, Accounting, HRM, CRM, Project, Sales, Contract, Zoom, Appointment), and tailor message copy language-wise as needed. Whenever an enabled event fires—such as assigning a project task, confirming an appointment, issuing a contract, or creating a user—Dash SaaS renders the localized SMS template and dispatches an authenticated request to Sinch's XMS Batches API so the recipient receives an immediate text message even while completely offline.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Provision Sinch Plan ID Token and Sender Number"] --> B["Save Sinch Credentials and User Phone Numbers"]
  B --> C["Customize Language-Wise SMS Templates and Toggles"]
  C --> D["ERP HRM or Project Event Triggers in Dash"]
  D --> E{"User Phone Present and Toggle On"}
  E -->|"No"| F["Skip SMS Dispatch"]
  E -->|"Yes"| G["POST Localized SMS Batch to Sinch API"]
  G --> H["Carrier Delivers Offline SMS to Mobile Handset"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Sinch API Credential Setup | Admin enters Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number under Settings -> System Settings -> Sinch SMS and saves | Stores tenant Sinch credentials and binds the Sinch SMS REST transport adapter for outbound notifications | Confirms saved settings and exposes module toggles plus language-wise message template editors |
| Multilingual Template Customization | Admin edits an event notification message (such as New User or task reminder) for a chosen language and saves | Persists locale-indexed SMS template text mapped to the corresponding ERP event key | Ensures subsequent Sinch SMS alerts transmit localized copy matching the tenant or recipient language |
| Offline Task, Booking & HRM SMS Dispatch | Manager creates a user, assigns a project task, schedules a Zoom/Appointment, or triggers an HRM/Contract update | Resolves recipient phone number, interpolates dynamic variables into the localized template, and calls Sinch's /xms/v1/{service_plan_id}/batches endpoint | Delivers an instant SMS text alert to the user's phone regardless of data connectivity |
| Missing Phone Number or Regional Endpoint Mismatch | Event triggers for a user created without a phone number or when the Service Plan belongs to Sinch's EU vs US regional cluster | Listener either skips empty phone numbers or receives HTTP 401/404 from the wrong Sinch regional base URL without breaking the ERP transaction | Parent Dash SaaS action completes normally, while the SMS fails to send without in-app delivery diagnostics |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sinch SMS Add-On lets you send quick SMS alerts to users directly from your system. It helps you share important information like task updates, reminders, or confirmations through text messages. You can connect it with different Add-Ons to send messages automatically when certain actions happen. This makes it easy to keep users informed, even when they’re not online.

### How To Install The Add-On?

To Set Up the Sinch SMS Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: You need to add your phone number while creating the user to have access to the Sinch SMS Add-On.

### How To Use The Sinch SMS Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Sinch SMS.
- On that page, you have to enter the Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number with the help of which you can send messages via Sinch SMS.

- **UI Screenshot:** `sinch-sms-dash1.webp` — Sinch SMS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sinch-sms-dash/sinch-sms-dash1.webp))

- To generate the Credentials, you can follow this link: https://community.sinch.com/t5/SMS/How-do-I-create-an-SMS-Service-API/ta-p/8400
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `sinch-sms-dash2.webp` — Sinch SMS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sinch-sms-dash/sinch-sms-dash2.webp))

- For example, If you enable the create user setting from General, then the notification via Sinch SMS will be sent to that particular user when the user is created. General Accounting Appointment CMMS Contract HRM CRM Sales Project Zoom Meeting Fix Equipment Visitor Management WordPress Woocommerce Feedback School / Institute Management Cleaning Management Machine Repair Management Hospital Management Timesheet Notes Internal knowledge Innovation Center ToDo Documents So, this is how you can use the Sinch SMS Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product visuals and 2 documentation screenshots, Sinch SMS follows Dash SaaS's clean System Settings notification pattern—featuring three Sinch credential inputs (Service Plan ID, API Token, Sender Number), a Sinch Community guide link, language-wise message template inputs, and a categorized grid of module toggles. Notably absent are a Sinch EU/US regional cluster selector, delivery report (DLR) logs, and character/Unicode segment counters to guard against multi-part SMS billing overruns.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sinch SMS Add-On? | `sinch-sms-dash1.webp` | Sinch SMS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sinch-sms-dash/sinch-sms-dash1.webp) |
| 2 | How To Use The Sinch SMS Add-On? | `sinch-sms-dash2.webp` | Sinch SMS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sinch-sms-dash/sinch-sms-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 February 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Sinch SMS Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : Sinch SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Sinch Regional Cluster Selector (US/EU/AU/BR) & Delivery Report Webhooks

Sinch mandates region-specific base URLs (us.sms.api.sinch.com vs eu.sms.api.sinch.com); add an explicit Region dropdown alongside Service Plan ID, and ingest Sinch Delivery Report (DLR) callbacks to surface per-batch delivery/failure telemetry in an admin SMS audit table.

### 6.2 [UX & UI] Multilingual GSM-7/UCS-2 Segment Meter & Placeholder Token Picker

Because Sinch SMS supports language-wise customization (where Arabic, Hindi, or CJK scripts switch SMS encoding from 160-char GSM-7 to 70-char UCS-2), embed a live character/segment cost estimator and clickable merge-variable chips inside the template editor.

### 6.3 [Workflow & Automation] True Sinch Batch Grouping for High-Volume Broadcasts

Sinch's Batches API natively supports sending to up to 1,000 recipients in a single parameterized HTTP call; batch bulk events (like company announcements, holiday notices, or monthly payslip-ready runs) into single Sinch batch calls instead of N sequential single-SMS API loops.

### 6.4 [Security & Compliance] Alphanumeric Sender ID Rules, Opt-Out Registry & Token Encryption

Validate country-specific sender constraints (short codes vs 10DLC vs Alphanumeric Sender IDs), enforce an automated opt-out suppression table for regulatory compliance, and encrypt stored Sinch API Tokens with a Test SMS verification button.

### 6.5 [Master HRMS Integration] Multilingual Frontline Workforce Alerts & Emergency Mass-Notification Engine

Capitalize on Sinch's high-volume batch architecture and built-in language-wise templates inside Master HRMS to reach blue-collar, multilingual, offline workforces—powering shift roster changes in each employee's native language, payroll disbursement alerts, and urgent workplace safety/weather mass broadcasts.
