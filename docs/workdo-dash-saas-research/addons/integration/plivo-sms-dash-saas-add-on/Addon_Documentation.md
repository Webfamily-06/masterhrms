# Plivo SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/plivo-sms-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Plivo SMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Plivo SMS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/plivo-sms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PlivoSMS |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 499 words |
| **Embedded Workflow Screenshots** | 1 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Project, Sales, Contract, Zoom, Appointment |
| **Detected UI Actions** | Create, Submit |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in the Plivo Console (`console.plivo.com`), where the administrator creates and verifies a Plivo account, copies their Auth ID and Auth Token from the dashboard, and either buys a Plivo phone number or registers a country-compliant Alphanumeric Sender ID. Inside WorkDo Dash SaaS, they verify that target users have phone numbers entered during user creation, then navigate to Settings > System Settings > Plivo SMS, paste the Plivo Auth ID, Auth Token, and Sender Number, and select which Add-On events should emit SMS notifications. Whenever an enabled event fires across HRM, Projects, CRM, Accounting, or Appointments, Dash SaaS submits an outbound SMS request to Plivo's Messaging API using the configured sender identity, delivering instant alerts to the recipient's mobile handset.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Provision Plivo Account Auth ID Token and Sender Number"] --> B["Confirm User Phone Numbers Recorded on Profiles"]
  B --> C["Save Plivo Credentials in System Settings / Plivo SMS"]
  C --> D["Enable Target Module Notification Toggles"]
  D --> E["Domain Event Triggers in HRM CRM Accounting or Projects"]
  E --> F["Call Plivo Messaging API with Configured Sender ID"]
  F --> G["Deliver Real-Time SMS Alert to Recipient Mobile"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Plivo Console Credential Binding | Admin enters Plivo Auth ID, Plivo Auth Token, and Plivo Sender Number (or Alphanumeric ID) in System Settings > Plivo SMS and saves | Stores HTTP Basic credentials (`Auth ID:Auth Token`) and sender `src` identifier for workspace SMS transport | Activates Plivo SMS routing and persists configuration in workspace settings |
| Per-Module Event Toggle Configuration | Admin selects specific Add-On notification switches (e.g., new task alerts, deadline reminders, appointment confirmations) | Saves boolean notification flags determining which domain listeners invoke the Plivo client | Enforces selective SMS delivery so only high-priority updates consume Plivo messaging credits |
| Automated Event-Driven SMS Dispatch | Toggled operational event fires (e.g., project update, contract creation, HR alert) | Resolves recipient user's phone number (`dst`), pairs it with configured `src` Sender Number, and calls Plivo `/v1/Account/{auth_id}/Message/` | Delivers SMS via Plivo's carrier network directly to the user's phone even when logged out |
| Sender ID / Carrier Compliance Rejection | Admin configures an Alphanumeric Sender ID for a destination country that prohibits alphanumeric senders (such as US/Canada without 10DLC) | Plivo API returns an HTTP 400/403 carrier compliance error during message dispatch | Message fails silently unless logged; primary ERP transaction still commits |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Plivo SMS Add-On allows you to send SMS notifications to users quickly and easily. It helps you share updates like task alerts, reminders, or confirmations through text messages. You can link it with other Add-Ons so that messages are sent automatically when certain actions take place. This helps keep users informed in real time, even if they are not using the app.

### How To Install The Add-On?

To Set Up the Plivo SMS Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: You need to add your phone number while creating the user to have access to the Plivo SMS Add-On.

### How To Use The Plivo SMS Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Plivo SMS.
- On that page, you have to enter the Plivo Auth ID, Plivo Auth Token, and Plivo Sender Number, with the help of which you can send messages via Plivo SMS. Plivo SMS
- To generate the Credentials, you can follow the following steps:

#### Step 1: Create a Plivo Account

- Go to https://www.plivo.com/
- Click Sign Up or Log In.
- Verify your email and phone number as prompted.

#### Step 2: Get Your Auth ID & Auth Token

- After logging in, go to the Plivo Console: https://console.plivo.com/
- On the Dashboard, you’ll see your:
- Auth ID
- Auth Token

#### Step 3: Get Your Sender ID (Phone Number)

- You can either buy a phone number or request an alphanumeric sender ID (depending on the country):
- Option 1: Buy a Plivo Number (for most countries)
- In the Plivo Console, go to:
- Phone Numbers > Buy Numbers
- Direct Link
- Choose your country and search for numbers with SMS capability.
- Click Buy next to a number to purchase it.
- This number becomes your Sender ID (used as the “from” number when sending SMS).
- Option 2: Register an Alphanumeric Sender ID (for certain countries)
- Go to Messaging > Sender IDs in the Console:
- Sender ID Registration
- Click Register Sender ID
- Fill in details like:
- Desired Sender ID (e.g., MYBRAND)
- Business name, use case, sample message
- Target country
- Submit and wait for approval (depends on country regulations)

> [!NOTE]
> Note: Alphanumeric sender IDs may require registration and regulatory approval in some countries, like India.

- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language-wise. For example, if you want to change the message for new user notifications, you can do it here.
- For example, If you enable the create user setting from General, then the notification via Plivo SMS will be sent to that particular user when the user is created. General Accounting Appointment CMMS Contract HRM CRM Sales Recruitment Project Zoom Meeting Fix Equipment Visitor Management WordPress Woocommerce Feedback School Institute Management Cleaning Management Machine Repair Management Hospital Management Timesheet Notes Internal knowledge Innovation Center ToDo Documents So, this is how you can use the Plivo SMS Add-On very easily.

- **UI Screenshot:** `plivo-sms-dash1.webp` — Plivo SMS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plivo-sms-dash/plivo-sms-dash1.webp))

- **UI Screenshot:** `plivo-sms-dash1.webp` — Plivo SMS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plivo-sms-dash/plivo-sms-dash1.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (1 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and only 1 documentation screenshot, Plivo SMS resides purely within System Settings > Plivo SMS as a 3-field credential panel plus module toggle list. While its setup guide is noticeably clearer than Vonage's—explicitly walking through Plivo Auth ID, Auth Token, and purchased number vs Alphanumeric Sender ID—it still lacks a Test Send widget, Plivo Powerpack selection, delivery status callback table, or message template customization screen.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Step 3: Get Your Sender ID (Phone Number) | `plivo-sms-dash1.webp` | Plivo SMS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plivo-sms-dash/plivo-sms-dash1.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 10 March 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Plivo SMS Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Plivo SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Support Plivo Powerpacks and Signed Callback Webhooks for Delivery & Cost Auditing

Hardcoding a single `Plivo Sender Number` fails for multi-country workforces (e.g., US requires 10DLC/Toll-Free while UK/India use Alphanumeric/DLT). Support Plivo Powerpack UUIDs for automatic geo-matched local sender selection and ingest Plivo `url` status callbacks (`queued`, `sent`, `delivered`, `undelivered`, `total_amount`) into a workspace SMS billing ledger.

### 6.2 [UX & UI] Add Credential Health Check (Account Balance & Number Fetch) Inside Settings

Immediately upon pasting Auth ID and Auth Token, call Plivo's Account and Numbers APIs to verify credentials, display current Plivo cash credits, and auto-populate a dropdown of owned Plivo phone numbers—preventing typos in the Sender Number field.

### 6.3 [Security & Compliance] Implement Plivo Signature v3 Verification on Callbacks and Mask Auth Tokens in UI

Mask the stored Plivo Auth Token after save (showing only last 4 chars), encrypt it at rest in the database, and verify `X-Plivo-Signature-V3` headers on any incoming delivery receipt or two-way reply webhooks.

### 6.4 [Master HRMS Integration] Enable Two-Way Plivo SMS Replies for Employee Shift Acceptance and Leave Confirmation

Because Plivo purchased phone numbers natively support inbound SMS webhooks, let Master HRMS employees reply `YES`/`NO` via SMS to accept open shift swaps or acknowledge emergency safety check-ins without needing smartphone data connectivity.
