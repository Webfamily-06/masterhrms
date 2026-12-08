# Zita SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zitasms-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | ZitaSMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage ZitaSMS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/zitasms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZitaSMS |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 388 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Project, Sales, Contract, Zoom, Appointment |
| **Detected UI Actions** | Download |

---

## 2. End-to-End Functional Flow Explanation

Setup begins outside WorkDo by logging into Zita SMS, downloading and pairing the Zita SMS mobile/gateway device app to obtain an active Zita SMS Device ID, and generating a Zita SMS API Key. Inside WorkDo Dash SaaS, administrators confirm that phone numbers are populated during user creation, open Settings > System Settings > Zita SMS, paste the Zita SMS API Key and Zita SMS Device ID, and select which Add-Ons should emit SMS alerts. During live operations, whenever a toggled business action fires (such as assigning a task, logging a CRM lead, or sending an HR reminder), Dash SaaS submits the payload to the Zita SMS API targeting the configured Device ID, which pushes the message to the paired local SIM device for instant mobile dispatch.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Log In to Zita SMS and Pair Local SMS Gateway Device"] --> B["Copy Zita SMS API Key and Device ID"]
  B --> C["Ensure User Phone Numbers Added at Creation"]
  C --> D["Configure API Key Device ID and Toggles in Settings"]
  D --> E["Subscribed Module Event Triggers in Dash SaaS"]
  E --> F["API Queues SMS onto Paired Zita SMS Device"]
  F --> G["Paired SIM Device Dispatches SMS to Recipient"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Device & API Key Pairing | Admin enters Zita SMS API Key and Zita SMS Device ID under System Settings > Zita SMS and saves | Persists gateway API token and target physical/Android device identifier for workspace SMS routing | Binds Dash SaaS notifications to the specified Zita SMS relay device |
| Module Event Selection | Admin chooses which Add-Ons trigger SMS alerts | Stores per-module notification toggles across General, Accounting, HRM, CRM, Project, Sales, Contract, Zoom, and Appointment | Controls message volume dispatched through the paired SIM device to respect local carrier daily SMS limits |
| Device-Relayed SMS Dispatch | Enabled operational update fires (e.g., task reminder, client service update, HR alert) | Calls Zita SMS API with API Key, Device ID, recipient phone number, and alert text | Routes the message through the connected Zita SMS device onto the local mobile network in real time |
| Paired Device Offline / Carrier Throttle Edge Case | Event triggers while the paired Android/SIM gateway device is offline, uncharged, or hits carrier anti-spam throttling | Zita SMS queues or drops the dispatch depending on device heartbeat status | Without device health monitoring in Dash SaaS, administrators remain unaware of stalled SMS queues |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Zita SMS Add-On helps you send SMS notifications directly to users. It’s useful for sending quick updates like task alerts, reminders, or confirmations through text messages. You can connect it with other Add-Ons so messages are sent automatically when certain actions happen. This makes it easy to keep users updated, even when they’re not logged into the system.

### How To Install The Add-On?

To Set Up the Zita SMS Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note:You need to add your phone number while creating the user to have access to the Zita SMS Add-On.

### How To Use The Zita SMS Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Zita SMS.
- On that page, you have to enter the Zita SMS API Key, and Zita SMS Device with the help of which you can send messages via Zita SMS.
- To generate the Credentials, you can follow the following steps:
  - Log in to Zita SMS
  - Go to: https://my.zitasms.com
  - Enter your email and password to log in.
  - Get Your API Key.
  - After login, go to the “API Settings” or “API Key” section.
  - Copy the API Key from there.
  - Get Device
  - To connect a device.
  - How Zita SMS Works: https://www.zitasms.com/how-to-use.php
  - Download Zita SMS Gateway App from Google Play Store: https://my.zitasms.com
  - Install and open the app.
  - Log in with your Zita SMS account.
  - The device will sync and appear on the Devices page of the dashboard.
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language wise, for example, if you want to change the message for new user notifications, you can do it here.
- For example, if you enable the create user setting from General, then the notification via ZitaSMS will be sent to that particular user when the user is created. General Accounting Appointment CMMS Contract HRM CRM Sales Project Zoom Meeting Fix Equipment Visitor Management WordPress Woocommerce Feedback School / Institute Management Cleaning Management Machine Repair Management Hospital Management Timesheet Notes Internal knowledge Innovation Center ToDo Documents So, this is how you can use the Zita SMS Add-On very easily.

- **UI Screenshot:** `zita-sms-dash1.webp` — zitasms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zita-sms-dash/zita-sms-dash1.webp))

- **UI Screenshot:** `zita-sms-dash2.webp` — zitasms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zita-sms-dash/zita-sms-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 guide screenshots, Zita SMS uses the minimal System Settings-only configuration layout (API Key input, Zita SMS Device input, and Add-On toggles). Notably, unlike cloud SMPP gateways, its operational reliability hinges completely on a paired external device—yet the UI displays no online/offline device heartbeat indicator, SIM slot selector, or queued message backlog.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Zita SMS Add-On? | `zita-sms-dash1.webp` | zitasms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zita-sms-dash/zita-sms-dash1.webp) |
| 2 | How To Use The Zita SMS Add-On? | `zita-sms-dash2.webp` | zitasms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zita-sms-dash/zita-sms-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 March 2025 | **Last Update:** 15 June 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Zita SMS Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Zita SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Device Online Heartbeat Monitoring, Multi-Device Failover, and SIM Slot Selection

A single SIM-backed gateway device is a single point of failure (battery drain, Wi-Fi drop, carrier SIM block). Poll Zita's device status endpoint to render a live Online/Offline badge in Settings, allow configuring a secondary backup Device ID or cloud SMS fallback (e.g., Twilio/Plivo), and support Dual-SIM slot selection.

### 6.2 [Workflow & Automation] Implement Outbound Rate-Pacing (Msgs/Minute) to Prevent Carrier SIM Suspension

Mobile carriers aggressively suspend consumer SIM cards that burst dozens of identical texts within seconds (e.g., when publishing company announcements or payroll alerts). Queue outbound Zita SMS calls with configurable pacing (e.g., 1 SMS every 5–10 seconds) and daily SIM send caps.

### 6.3 [Security & Compliance] Enforce Strict Device Ownership Audit and Block Sensitive PII/OTP Over Unmanaged Consumer SIMs

Messages sent via an Android SIM gateway remain visible in the physical handset's Sent SMS app, exposing sensitive employee HR/salary notices to whoever holds the phone. Add policy warnings and restrict Zita SMS to non-confidential operational reminders while keeping confidential payroll/OTP traffic on cloud gateways.

### 6.4 [Master HRMS Integration] Use Local SIM-Gateway Relay for Remote Field-Site Attendance & Shift Reminders in Low-Budget Regions

In Master HRMS deployments for rural factories, construction sites, or local SMBs with unlimited domestic SIM SMS bundles, allow branch-level Zita Device mapping so each physical office/plant sends local shift and gate-pass alerts from its own regional SIM number.
