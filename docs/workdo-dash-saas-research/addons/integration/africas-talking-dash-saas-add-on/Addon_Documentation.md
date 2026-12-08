# Africa’s Talking — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/africas-talking-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Africa’s Talking – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Africa’s Talking integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/africas-talking-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AfricaTalking |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 687 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Project, Sales, Invoice, Contract, Zoom, Appointment |
| **Detected UI Actions** | Assign, Generate, Create, Submit |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on `account.africastalking.com` where the admin registers, verifies their email, and optionally validates flows using the free-credit Sandbox test app before switching to Teams for live production. Under Teams, they create a Team, create an App (assigning team members), navigate to Profile > Settings > API Key to generate an API Key (confirmed via account password), and submit approval requests for a Short Code or Alphanumeric Sender ID under SMS settings. Inside WorkDo Dash SaaS, they open Settings > System Settings > Africa's Talking, paste the generated credentials, enable desired per-Add-On notification switches, and customize notification copy language-wise. During runtime, whenever a toggled business event occurs—such as task assignment, invoice payment confirmation, appointment reminder, or HR update—Dash SaaS calls Africa's Talking's SMS API to deliver localized text alerts reliably across African telecom operators.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register on Africa Talking and Test in Sandbox"] --> B["Create Production Team App and Generate API Key"]
  B --> C["Request Approval for Short Code or Alphanumeric Sender ID"]
  C --> D["Paste Credentials in System Settings / Africa Talking"]
  D --> E["Enable Add-On Toggles and Customize Language Templates"]
  E --> F["Business Event Triggers in HRM CRM Invoice or Projects"]
  F --> G["Dispatch Localized SMS Across African Carrier Networks"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Sandbox vs Production Credential Binding | Admin pastes Africa's Talking Username/App credentials, API Key, and approved Sender ID/Short Code in System Settings and saves | Stores workspace credentials targeting either the Sandbox endpoint (`api.sandbox.africastalking.com`) or Production endpoint (`api.africastalking.com`) | Activates Africa's Talking SMS dispatch and unlocks module toggle switches and multilingual template editors |
| Language-Wise Notification Template Update | Admin customizes event message text (e.g., New User) for a chosen language and saves | Saves localized notification template mapped to `(event_key, locale)` in System Settings | Ensures outbound SMS notifications match regional workforce and customer languages |
| Cross-Module Pan-African SMS Alert | Enabled event executes (status change, task assignment, payment confirmation, appointment reminder, or HR alert) | Formats localized message and sends POST to Africa's Talking `/version1/messaging` API with configured `from` Sender ID/Short Code | Delivers immediate SMS across African telcos (Safaricom, MTN, Airtel, etc.) to recipients with basic or offline phones |
| Unapproved Sender ID / Country Regulation Failure | Admin attempts production SMS dispatch before Africa's Talking approves the requested Short Code or Alphanumeric Sender ID | Africa's Talking API returns `InvalidSenderId` or country-specific carrier rejection status | Primary ERP transaction commits, while missing in-app delivery status logs obscure the sender-ID approval blocker |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Africa’s Talking notifications are vital for real-time communication and keeping users informed efficiently. They provide instant updates on tasks, invoices, users, and more. With customization options and integration with Add-Ons like New Task Assign and Invoice, Africa’s Talking ensures teams stay well-informed and productive.

### How To Install the Add-On?

To Set Up the Africa’s Talking Add-On, you can follow this link: Setup Add-On.

### How to use Africa’s Talking Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Africa’s Talking.
- To generate the API key, you can follow the steps given below.
- After you do this, you get a chance to choose the notification settings. Here is how you can enable or disable the notifications for the various Add-Ons.
- You can customize notification messages language-wise. For example, if you want to change the message for new user notifications, you can do it here.
- For example, if you enable the create user setting from General, then the notification via Africa’s Talking will be sent to that particular user when the user is created.

- **UI Screenshot:** `africa-talking-dash1.webp` — africa talking ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/africa-talking-dash/africa-talking-dash1.webp))

- **UI Screenshot:** `africa-talking-dash2.webp` — africa talking ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/africa-talking-dash/africa-talking-dash2.webp))

### How to Generate the API Credentials

Go to: https://account.africastalking.com/auth/login

- Click “Register” to create a new account.
- Fill in your email, name, and password and submit the form.
- Verify your email to activate the account.
- Log in to your account after verification.

#### Understanding the Dashboard

- After logging in, you will see two sections: Sandbox and Teams.
- Sandbox: For development and testing purposes. Comes with a test app and free credits.
- Teams: For real/live production use, where you can manage real services and billing.

#### How to Use Sandbox

- Sandbox allows you to test all services without using real money.
- It includes a pre-configured test app with credentials.
- You can test sending SMS, making API calls, etc., within the sandbox environment.

#### Create a Team (Production Environment)

- From the main dashboard, go to the Teams section.
- Click “Create Team”.
- Enter your team name and other required details.
- Once the team is created, you can create apps and manage members under this team.

#### Create Apps and Assign Members

- Go to Teams, find Your Team, and click on Apps.
- Click “Create App”.
- Enter the app name and submit.
- Your new app will appear in the app list on the dashboard.
- To assign members to the team, go to Teams → Your Team → Members.
- Click “Invite Member” and enter their email address.

#### Access Dashboard for an App

- Go to Teams, select your team, and click on the app name.
- You will be redirected to the Dashboard where you can manage SMS, USSD, Payments, Voice, etc.

#### Generate API Key

- Click your profile icon and go to Settings.
- Navigate to the API Key section.
- Click “Generate New API Key”.
- Enter your account password when prompted.
- A confirmation email will be sent. Click the button in the email to generate your key.
- Copy and save the API Key for future use.

#### Create / Request Short Codes

- Go to Dashboard, click SMS, and click on Shortcodes.
- If there are no shortcodes listed, click “Request Short Code”.
- Fill in the online request form with business name, use case, and location details.
- Submit the request for approval. Africa’s Talking team will respond after reviewing.

#### Create / Request Alphanumeric Sender ID

- Go to Dashboard, find SMS, and click Alphanumerics.
- Click “Request Alphanumeric Sender ID”.
- Enter your preferred sender name (e.g., COMPANY NAME), use case, and other details.
- After generating the credentials, navigate to the platform, go to system settings, and paste the credentials in the Africa’s Talking section.
- You can customize notification messages language-wise. For example, if you want to change the message for new user notifications, you can do it here.
- For example, if you enable the create user setting from General, then the notification via Africa’s Talking will be sent to that particular user when the user is created. General Accounting Appointment CMMS Contract HRM CRM Sales Recruitment Project Zoom Meeting Fix Equipment Visitor Management WordPress (WooCommerce) Feedback School-Institute Management Cleaning Management Machine Repair Management Hospital Management Timesheet Notes Internal Knowledge (KB) Innovation Center ToDo Documents So, this is how you can use Africa’s Talking Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 5 product images and 2 documentation screenshots, Africa's Talking pairs a remarkably thorough step-by-step portal onboarding guide (covering Sandbox, Teams, Apps, Password-protected API Key generation, Shortcodes, and Alphanumerics) with a compact System Settings UI (credentials inputs, module notification toggles, and language-wise message customization). Despite the SEO title highlighting USSD and the guide noting USSD/Payments/Voice on the Africa's Talking dashboard, the Dash SaaS interface contains zero USSD session menus, webhook endpoints, or voice/payment controls.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use Africa’s Talking Add-On? | `africa-talking-dash1.webp` | africa talking | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/africa-talking-dash/africa-talking-dash1.webp) |
| 2 | How to use Africa’s Talking Add-On? | `africa-talking-dash2.webp` | africa talking | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/africa-talking-dash/africa-talking-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 22 April 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 1
- **v7.4** (April 21st 2026) [Updated]: Add-on : AfricaTalking Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Explicit Sandbox/Production Environment Switch and Delivery Report Webhook Logging

Africa's Talking uses distinct API endpoints and usernames (`sandbox` vs production app username) for testing versus live traffic. Add an explicit Environment toggle (Sandbox vs Live) with a built-in Sandbox Simulator tester, plus a webhook endpoint ingesting Africa's Talking Delivery Reports (`Success`, `Rejected`, `UserInBlacklist`, `InsufficientBalance`) and live credit balance.

### 6.2 [Workflow & Automation] Deliver Real USSD & Two-Way Shortcode Workflows Mentioned in Positioning

In regions with low smartphone/data penetration, USSD (`*384*...#`) and two-way Short Codes are transformative. Implement an Africa's Talking USSD Callback controller so field employees can dial a USSD code on feature phones to check leave balances, clock in/out of shifts, or confirm payslip status.

### 6.3 [Security & Compliance] Enforce Country-Specific Sender ID & Telco Registration Validation

African markets (Kenya, Nigeria, Uganda, Tanzania, Ghana, South Africa) enforce different sender-ID whitelisting and DND rules per country code. Map recipient country prefixes (`+254`, `+234`, `+256`, `+27`) to country-approved Sender IDs automatically so cross-border African enterprises do not suffer carrier drops.

### 6.4 [Master HRMS Integration] Combine Africa's Talking SMS/USSD with Mobile-Money (M-Pesa/Airtel Money) Payroll Alerts

For African enterprises running Master HRMS, connect Africa's Talking localized SMS alerts (Swahili, French, English) directly to mobile-money salary disbursements, field-crew attendance check-ins via USSD, and instant shift-roster broadcasts for non-desk workers.
