# Telesign SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/telesign-sms-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Telesign SMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Telesign SMS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/telesign-sms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TelesignSMS |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 341 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Project, Sales, Contract, Zoom, Appointment |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by registering a Telesign account and retrieving the Telesign Customer ID and API Key from the Telesign portal, while verifying that users have phone numbers saved during creation. Inside WorkDo Dash SaaS, the admin opens Settings > System Settings > Telesign SMS, saves the Telesign Customer ID and API Key, enables or disables specific Add-On notification switches under Notification Settings, and optionally edits notification copy language-by-language (for example customizing the New User alert per workspace locale). Whenever an enabled business event triggers across HRM, CRM, Projects, or Accounting, Dash SaaS resolves the recipient's phone number and preferred language template and dispatches an authenticated REST call to Telesign's Messaging API for immediate mobile delivery.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Retrieve Telesign Customer ID and API Key"] --> B["Ensure Phone Number Added During User Creation"]
  B --> C["Enter Credentials in System Settings / Telesign SMS"]
  C --> D["Toggle Module Notifications and Edit Language Templates"]
  D --> E["Enabled Event Fires in HRM CRM Accounting or Projects"]
  E --> F["Select Locale Template and Call Telesign Messaging API"]
  F --> G["Deliver Real-Time SMS Alert to Recipient Mobile"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Telesign Credential Configuration | Admin enters Telesign Customer ID and Telesign API Key in System Settings > Telesign SMS and saves | Stores HTTP Basic / HMAC Telesign credentials (`Customer ID` + base64 `API Key`) for outbound API authorization | Activates Telesign SMS transport and unlocks module toggle switches and language template editors |
| Language-Wise Template Customization | Admin edits a notification message template (e.g., New User) for a specific language and saves | Persists localized notification copy keyed by `(event_key, language_code)` in workspace settings | Subsequent SMS alerts for that event render using the admin's customized localized copy |
| Cross-Module Notification Dispatch | Subscribed event executes (e.g., task assignment, project update, appointment alert) for a user with a stored phone number | Resolves language template, interpolates event variables, and submits POST to Telesign Messaging API (`message_type: ARN`) | Delivers localized real-time SMS directly to the recipient's mobile phone |
| Invalid Number / Trial Restriction Response | Event triggers toward a non-verified number on a Telesign trial account or malformed phone number | Telesign API rejects delivery with a status code (`status.code` e.g. 230/290) | Core workflow completes uninterrupted, though admins lack an in-app Telesign error log to diagnose rejected messages |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Telesign SMS Add-On is a powerful messaging solution that enables businesses to send instant and reliable SMS notifications. Designed for seamless communication, this Add-On ensures timely updates for customers and team members, enhancing engagement and operational efficiency. Whether it’s transactional alerts, appointment reminders, promotional messages, or verification codes, Telesign SMS provides a fast and cost-effective way to reach users. With easy integration and high deliverability, businesses can streamline their communication processes while maintaining full control over their messaging needs.

### How To Install The Add-On?

To set up the Telesign SMS Add-On, follow this link: Setup Add-On.

> [!NOTE]
> Note: You need to add your phone number while creating the user to have access to the Telesign SMS Add-On.

### How To Use The Telesign SMS Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Telesign SMS.
- On that page, you have to enter the Telesign customer ID and Telesign API Key, with the help of which you can send messages via Telesign SMS.

- **UI Screenshot:** `telesign-sms-dash1.webp` — Telesign SMS Settings Configuration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telesign-sms-dash/telesign-sms-dash1.webp))

- You will need to create an account in Telesign SMS before you generate the API Key. Once you create an account, you can easily get it.
- To find the Telesign Customer ID and API key, you can follow this link: https://support.telesign.com/s/article/Find-Customer-ID-and-API-Key
- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.
- You can customize notification messages language-wise. For example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `telesign-sms-dash2.webp` — Telesign SMS Notification Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telesign-sms-dash/telesign-sms-dash2.webp))

- For example: If you enable the create user setting from General, then the notification via Telesign will be sent to that particular user when the user is created. General Accounting Appointment CMMS Contract HRM CRM Sales Project Zoom Meeting Fix Equipment Visitor Management WordPress Woocommerce Feedback School / Institute Management Cleaning Management Machine Repair Management Hospital Management Timesheet Notes Internal knowledge Innovation Center ToDo Documents So, this is how you can use the Telesign SMS Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and 2 documentation images, Telesign SMS improves upon bare-bones peers like Vonage and Fast2SMS by adding a language-wise notification message customization panel inside System Settings alongside Customer ID/API Key inputs and module event switches. However, there is a stark disconnect between its marketplace SEO title ('SMS Verification and OTP Integration for Signups') and the actual UI, which contains zero OTP login/signup settings, PhoneID fraud scoring, or verification rate-limit screens.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Telesign SMS Add-On? | `telesign-sms-dash1.webp` | Telesign SMS Settings Configuration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telesign-sms-dash/telesign-sms-dash1.webp) |
| 2 | How To Use The Telesign SMS Add-On? | `telesign-sms-dash2.webp` | Telesign SMS Notification Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/telesign-sms-dash/telesign-sms-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 March 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Telesign SMS Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Telesign SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Actually Implement Telesign SMS Verify OTP & PhoneID Fraud Scoring for Auth & Onboarding

Close the gap between the SEO positioning and real capability: leverage Telesign's signature Verify API (2FA/MFA login OTP, password reset, ESS payroll bank-change step-up auth) and Telesign Score / PhoneID API to detect disposable VoIP numbers and SIM-swap risk during candidate/employee registration.

### 6.2 [Architecture & API] Specify Telesign `message_type` (OTP vs ARN vs MKT) and Ingest Transaction Callback Status

Telesign routes and prices messages differently based on `message_type` (`OTP`, `ARN` Alerts/Reminders/Notifications, `MKT`). Tag every message accurately, implement Telesign Callback Service webhooks for final delivery receipts, and add a searchable delivery status console.

### 6.3 [UX & UI] Add Dynamic Placeholder Variable Chips & Locale Fallback Preview in Template Editor

When customizing language-wise templates, admins risk breaking variable interpolation if syntax is undocumented. Show clickable variable tokens (`{user_name}`, `{task_title}`), a live preview per language, and safe fallback to workspace default language when a translation is empty.

### 6.4 [Master HRMS Integration] Use Telesign Step-Up SMS OTP to Protect High-Risk Employee Self-Service Changes

In Master HRMS, require Telesign SMS OTP verification whenever an employee updates direct-deposit bank details, downloads tax/W-2/Form-16 documents, or authorizes proxy leave approvals, while using localized templates to serve multilingual global workforces.
