# Fast2 SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/fast2sms-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Fast2SMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Fast2SMS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/fast2sms-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fast2SMS |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 329 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Project, Sales, Contract, Zoom, Appointment |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by creating a Fast2SMS account and generating an API Key in the Fast2SMS dashboard, while ensuring all target Dash SaaS users have mobile numbers populated when created. Inside Settings > System Settings > Fast2SMS, the admin pastes the Fast2SMS API Key and enables the specific Add-On notification switches they want monitored (such as task assignments, project updates, CRM alerts, or HR reminders). During live operations, whenever an enabled module action executes, WorkDo Dash SaaS resolves the user's phone number and invokes the Fast2SMS HTTP API to dispatch an immediate text message straight to the recipient's mobile phone.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Fast2SMS Account and Generate API Key"] --> B["Ensure Mobile Number Added on User Creation"]
  B --> C["Enter Fast2SMS API Key in System Settings / Fast2SMS"]
  C --> D["Select Enabled Module Notification Triggers"]
  D --> E["Module Activity Fires e.g. Task Assignment or HR Reminder"]
  E --> F["Transmit SMS Request via Fast2SMS API Key"]
  F --> G["Deliver Real-Time SMS to Indian Mobile Handset"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Single-Key Gateway Binding | Admin enters Fast2SMS API Key in System Settings > Fast2SMS and saves | Persists the API authorization key used in Fast2SMS `authorization` HTTP headers | Activates Fast2SMS notification routing for the workspace |
| Notification Scope Configuration | Admin toggles specific Add-On notification switches on or off | Stores workspace event notification flags across HRM, Accounting, CRM, Project, Sales, Contract, Zoom, and Appointment | Restricts Fast2SMS API calls to selected business updates so wallet balance is preserved |
| Event-Triggered SMS Delivery | Toggled event occurs (e.g., new task assigned, project status updated, or appointment reminder) | Looks up the target user's 10-digit Indian mobile number and submits an outbound POST request to Fast2SMS Bulk V2 API | Delivers instant SMS alert to the recipient's phone even without app or internet access |
| Wallet / DLT Route Failure Handling | Event triggers when Fast2SMS wallet balance is exhausted or route requires DLT approval | Fast2SMS API responds with error JSON (`return: false`) indicating insufficient balance or unapproved route/sender | Core module operation succeeds, but failed SMS dispatch is not surfaced in a dedicated delivery log UI |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Fast2SMS Add-On is a powerful messaging solution that enables businesses to send instant and reliable SMS notifications. Designed for seamless communication, this Add-On ensures timely updates for customers and team members, enhancing engagement and operational efficiency. Whether it’s transactional alerts, appointment reminders, promotional messages, or verification codes, Fast2SMS provides a fast and cost-effective way to reach users. With easy integration and high deliverability, businesses can streamline their communication processes while maintaining full control over their messaging needs.

### How To Install The Add-On?

To set up the Fast2SMS Add-On, follow this link: Setup Add-On.

> [!NOTE]
> Note: You need to add your phone number while creating the user to have access to the Fast2SMS Add-On.

### How To Use The Fast2SMS Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Fast2SMS.
- On that page, you have to enter the Fast2SMS API Key, with the help of which you can send messages via Fast2SMS.
- You will need to create an account in Fast2SMS before you generate the API Key. Once you create an account, you can easily generate the API Key.
- To generate the API key, you can follow this link: Documentation Link
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language-wise. For example, if you want to change the message for new user notifications, you can do it here.
- For example, if you enable the create user setting from General, then the notification via Zita SMS will be sent to that particular user when the user is created. General Accounting Appointment CMMS Contract HRM CRM Sales Recruitment Project Zoom Meeting Fix Equipment Visitor Management WordPress Woocommerce Feedback School / Institute Management Cleaning Management Machine Repair Management Hospital Management Timesheet Notes Internal Knowledge Innovation Center ToDo Documents So, this is how you can use the Fast2SMS Add-On very easily.

- **UI Screenshot:** `fast2sms-dash1.webp` — Fast2SMS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fast2sms-dash/fast2sms-dash1.webp))

- **UI Screenshot:** `fast2sms-dash2.webp` — fast2sms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fast2sms-dash/fast2sms-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Documented with 5 product screenshots and 2 guide images, Fast2SMS shares WorkDo's streamlined Settings-only SMS layout: a single API Key input panel paired with Add-On toggle controls, omitting any sidebar screen, wallet balance display, route selector (`q` Quick SMS vs `dlt` DLT SMS vs `otp`), or outbound audit log. Its documentation also leaves a placeholder 'Documentation Link' without specifying Fast2SMS's DLT Sender ID or Message ID parameters.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Fast2SMS Add-On? | `fast2sms-dash1.webp` | Fast2SMS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fast2sms-dash/fast2sms-dash1.webp) |
| 2 | How To Use The Fast2SMS Add-On? | `fast2sms-dash2.webp` | fast2sms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fast2sms-dash/fast2sms-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 February 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Fast2 SMS Updated
- **v5.9** (February 19th 2025) [Added]: Add-on : Fast2SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Explicit Fast2SMS Route Selector (DLT vs Quick SMS vs OTP) and Wallet Balance API Check

Fast2SMS's Bulk V2 API charges dramatically different rates for `q` (Quick SMS without DLT) versus `dlt` (TRAI DLT with registered Sender ID & Message ID). Expose a Route dropdown, conditional DLT Sender ID + per-event Message ID mapping, and a live `/dev/wallet` balance badge inside Settings.

### 6.2 [Security & Compliance] Sanitize Indian 10-Digit Mobile Numbers and Enforce DND/Transactional Routing Compliance

Fast2SMS expects clean 10-digit Indian numbers (stripping `+91` or leading `0`), whereas global user profiles often include `+91-` prefixes. Normalize phone numbers automatically before dispatch, reject non-Indian destinations gracefully, and warn admins if Quick SMS promotional routes risk TRAI DND filtering.

### 6.3 [UX & UI] Provide Inline Test SMS Diagnostics and Outbound Failure Queue

Surface exact Fast2SMS API error messages (invalid API key, low balance, DLT header mismatch) via a Test SMS button in Settings and log failed dispatches in a retryable audit table.

### 6.4 [Master HRMS Integration] Use Fast2SMS Low-Cost Route for Indian SMB Daily Attendance, Salary Credit, and Shift Alerts

For cost-sensitive Indian SMBs adopting Master HRMS, map Fast2SMS DLT templates directly to daily shift punch-in reminders, payroll bank-credit confirmations, and leave approvals with automatic monthly budget alerts per branch.
