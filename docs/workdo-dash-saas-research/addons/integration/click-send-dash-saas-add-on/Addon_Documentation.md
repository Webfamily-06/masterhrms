# Click Send — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/click-send-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | ClickSend – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage ClickSend messaging features in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/click-send-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ClickSend |
| **Documented Sections** | 33 |
| **Documentation Word Count** | 1147 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, POS, Project, Sales, Invoice, Contract, Zoom, Appointment, Lead, Deal |
| **Detected UI Actions** | Send, Save Changes, Create, Edit, Delete, Schedule, View, Approve, Reject, Convert |

---

## 2. End-to-End Functional Flow Explanation

Setup begins under Settings > Click Send, where the admin activates the Enable toggle, enters their ClickSend Username, API Key, and third required sender identifier from the ClickSend Developer portal, and configures per-module SMS event toggles under Notification Settings. Once active, automated SMS notifications fire whenever toggled events occur across HRM (payslips, leave approve/reject), Recruitment (interviews, convert to employee), Accounting, CRM, or Appointments. Simultaneously, operators access four dedicated sidebar workspaces: they build an external address book in Manage Contacts; dispatch immediate messages in Send SMS (choosing Custom, User, or Contact) and monitor Message ID/Status logs; queue future-dated group blasts in Scheduled SMS (multi-selecting Users/Contacts with a 160-char message and schedule timestamp); and trigger synthesized Voice Calls by selecting target, spoken Language, and Male/Female voice, tracking Call IDs and statuses in the call log.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure ClickSend Username API Key and Module Toggles"] --> B["Manage Contacts Directory with Address and Mobile"]
  A --> C["Automated Event Triggers Send Transactional SMS"]
  B --> D{"Select Direct Outreach Channel"}
  D -->|"Instant SMS"| E["Send SMS to Custom User or Contact and Log Message ID"]
  D -->|"Timed SMS"| F["Schedule SMS with Multi-Select Recipients and Timestamp"]
  D -->|"TTS Voice"| G["Trigger Voice Call with Language and Male or Female Voice"]
  E --> H["Audit Delivery Status Logs Across SMS and Call Tables"]
  F --> H
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| ClickSend Credentials & Module Preferences | Admin enables Click Send toggle, saves Username, API Key, and sender field, and toggles module tabs under Notification Settings | Stores ClickSend REST Basic-Auth credentials and persists per-event SMS notification preferences | Activates automated cross-module SMS triggers and unlocks Manage Contacts, Send SMS, Scheduled SMS, and Voice Call menus |
| Instant SMS Dispatch with Dynamic Recipient Switch | Operator clicks Create on Send SMS, toggles Custom / User / Contact radio button, enters message, and submits | Dynamically renders either a phone input, employee User picker, or Contact picker, then invokes ClickSend `/v3/sms/send` API | Returns ClickSend Message ID and status, appending a tracked row (ID, Message ID, From, Recipient, Message, Status, Sent Time) to the Sent SMS log |
| Scheduled Multi-Recipient SMS Queuing | Operator selects Custom, Users (multi-select), or Contacts (multi-select), chooses future Schedule Date & Time, enters up to 160 chars, and submits | Validates 160-character boundary and schedule epoch, dispatching ClickSend SMS request with `schedule` Unix timestamp parameter | Registers the scheduled job in Manage Scheduled SMS (Message ID, To, Message, Scheduled At, Status) for automated future delivery |
| Text-to-Speech Voice Call Dispatch | Operator selects Custom/User/Contact target, picks Language and Female/Male Voice, enters message text, and submits | Invokes ClickSend `/v3/voice/send` TTS endpoint with voice gender and locale parameters | Places an automated phone call to the recipient and logs Call ID, To, Message, Created At, and Status in Manage Voice Calls |
| Automated Cross-Module Event SMS | HR approves/rejects leave, publishes a monthly payslip, or receptionist logs a New Visitor | Checks Click Send Notification Settings flag for the event and dispatches SMS via ClickSend API to the associated phone number | Delivers real-time mobile alert automatically without operator intervention |


### Documented Data Table Schemas
- **Columns:** ID, Message ID, From, Recipient, Message, Status, and Sent Time


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Click Send is a communication Add-On that enables you to send SMS messages, schedule SMS communications, make voice calls, and manage contacts across multiple business modules. It integrates seamlessly with various modules, including General, Accounting, Appointment, CMMS, Contract, HRM, CRM, Sales, Recruitment, Project, and many more. With Click Send, you can easily stay connected with your team and customers by sending real-time updates and automated notifications directly from your WorkDo Dash platform.

### How to Install the Add-On?

To Set Up the Click Send Add-On, you can follow this link: Setup Add-On.

### How to use the Click Send Add-On?


#### Settings Configuration

- To start using Click Send, you need to configure your account settings first. Go to Settings and then click on Click Send. At the top of the settings page, you will find the Enable Click Send Integration toggle. Turn this on to allow SMS notifications via Click Send.
- You will need three important details. Enter your unique Click Send User Name in the first field. Then add your unique Click Send API Key that you received from Click Send. Finally, enter the phone number that you used to create your Click Send account as your Sender Phone. Make sure you get the correct credentials from the official Click Send Developer Portal before setting up.
- To get these credentials, log in to your Click Send account or create a new one if needed. Visit the Click Send API documentation at: https://developers.clicksend.com/docs to generate your API key.
- The settings page also includes a Notification Settings section where you can manage SMS notification preferences across all integrated modules. Simply select any module tab and use the toggle switches to enable or disable specific notification events within that module.
- Once you have all the details, click Save Changes to activate, and click Send in your WorkDo Dash platform.

- **UI Screenshot:** `click-send-dash1.webp` — ClickSend ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash1.webp))

#### Manage Contact

- To create a new contact, click the “Create” button on the Manage Contacts page. Enter the Name, Email, Mobile No, City, State, Zip code, and click Create to save the contact.
- The Manage Contacts list page displays all saved contacts in a table with the columns, including Name, Email, Mobile No, City, State, Zip, and Actions. You can use the search bar to find the specific contacts.
- In the Actions column, click Edit to modify a contact’s details, or click the Delete to remove a contact from the system.

- **UI Screenshot:** `click-send-dash2.webp` — ClickSend ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash2.webp))

#### Send SMS

- After creating the contact record, navigate to the send SMS page. Here you can start sending a new SMS by clicking the “Create” button given at the top of the send SMS page.
- First, select the type by choosing one of the radio button options: Custom, User, or Contact. If you choose Custom, a mobile number field will appear where you can enter the recipient’s phone number directly. If you select User, a dropdown menu will show available users from your system. If you choose Contact, a dropdown will display your saved contacts. After selecting the recipient, enter your SMS message.
- On the list page, you’ll see all sent messages in a table with columns including ID, Message ID, From, Recipient, Message, Status, and Sent Time.

- **UI Screenshot:** `click-send-dash3.webp` — ClickSend ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash3.webp))

#### Scheduled SMS

- To schedule an SMS for future delivery, click the “Create” button on the Schedule an SMS page. Select the SMS Type using the radio buttons (Custom, Users, or Contacts). If you select Custom, a Mobile Number field will appear where you can enter the recipient’s phone number.
- If you select Users, a Users multi-select dropdown will appear, allowing you to choose one or more users from your system. If you select Contacts, a Contacts multi-select dropdown will appear, allowing you to choose one or more of your saved contacts.
- Next, set the Schedule Date & Time by selecting the date and time when you want the message to be sent. Then enter your message in the SMS Message field (up to 160 characters). Click Schedule SMS to set up the future delivery.
- The Manage Scheduled SMS list page displays all scheduled messages in a table with the columns, including Message ID, To, Message, Scheduled At, Status, and Actions. In the action column, you can use View to see the full message or Delete to remove that message.

- **UI Screenshot:** `click-send-dash4.webp` — ClickSend ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash4.webp))

#### Voice Call

- To create a new voice call, click the “Create” button on the voice call page. Select the Type using the radio buttons (Custom, User, or Contact). If you select Custom, a Mobile No field will appear where you can enter the recipient’s phone number.
- If you select User, a User dropdown will appear where you can select a single user from your system. If you select Contact, a Contact dropdown will appear where you can select a single saved contact.
- After, choose the Language from the language dropdown for the voice message. Then select the Voice type (Female or Male) from the Voice dropdown. Enter your message in the Message field (up to 500 characters), which will be converted to speech for the voice call. Click Create to initiate the voice call.
- The Manage Voice Calls list page displays all voice calls in a table with the columns, including Call ID, To, Message, Created At, Status, and Actions. In the Actions column, you can click the delete to remove call records from the system.

- **UI Screenshot:** `click-send-dash5.webp` — ClickSend ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash5.webp))

> [!NOTE]
> Note: Here is a list of some Add-Ons that we can easily connect to with the Click Send Add-On.

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Accounting

- New Customer
- New Revenue
- New Vendor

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
- New Pms

#### Contract

- New Contract

#### Hrm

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

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### Recruitment

- New Candidate
- Interview Schedule
- Convert To Employee
- New Job Posting

#### Project

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Zoom Meeting

- New Zoom Meeting

#### Fix Equipment

- New Accessories
- New Asset
- New Audit
- New Fix Equipment Component
- New Consumables
- New Licence
- New Fix Equipment Location
- New Maintenance

#### Visitor Management

- New Visitor
- New Visit Purposes

#### WordPress (WooCommerce)

- New Product

#### Feedback

- New Template
- New Feedback Rating

#### School / Institute Management

- New Teacher
- New Admissions
- New Parents
- New Students
- New Homework
- New Time Table

#### Cleaning Management

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

#### Machine Repair Management

- New Machine
- New Repair Request

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

#### Timesheet

- New Timesheet

#### Notes

- New Note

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

So, this is how you can use the Click Send Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product screenshots and 5 documentation images, Click Send stands out among Batch 6 SMS connectors for exposing both a complete System Settings notification matrix AND four full sidebar CRUD/log pages (Contacts, Send SMS, Scheduled SMS, Voice Calls). Its modal forms exhibit thoughtful conditional UI (radio buttons dynamically swapping Custom mobile inputs vs single/multi-select User and Contact dropdowns), and its log tables explicitly track ClickSend external IDs (`Message ID`, `Call ID`) alongside Status and timestamps.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `click-send-dash1.webp` | ClickSend | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash1.webp) |
| 2 | Manage Contact | `click-send-dash2.webp` | ClickSend | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash2.webp) |
| 3 | Send SMS | `click-send-dash3.webp` | ClickSend | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash3.webp) |
| 4 | Scheduled SMS | `click-send-dash4.webp` | ClickSend | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash4.webp) |
| 5 | Voice Call | `click-send-dash5.webp` | ClickSend | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/click-send-dash/click-send-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 July 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Click Send Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : ClickSend Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Ingest ClickSend Delivery Receipt (DLR) Webhooks and Cancel Scheduled Messages

While Send SMS, Scheduled SMS, and Voice Call tables display an initial Status column, ClickSend processes delivery asynchronously after API submission. Wire ClickSend DLR webhooks to update Status live (Delivered, Failed, Answered, Voicemail) and expose a Cancel action on pending Scheduled SMS rows.

### 6.2 [UX & UI] Lift Hard 160-Character Scheduled SMS Cap with Multi-Part Segment & Cost Preview

Enforcing a rigid 160-character ceiling on Scheduled SMS blocks non-English UCS-2 messages (70 chars/segment) and detailed shift notices. Replace the hard cap with a smart GSM-7/UCS-2 segment counter and ClickSend credit cost estimate before confirmation.

### 6.3 [Security & Compliance] Add Voice/SMS Calling-Window Guards and Timezone-Aware Scheduling

Scheduled SMS and automated TTS Voice Calls risk violating telemarketing/labor quiet-hour laws if the workspace timezone differs from recipient geography. Bind recipient timezone metadata (derived from City/State/Zip or Employee Branch) and enforce configurable quiet hours.

### 6.4 [Master HRMS Integration] Use ClickSend Voice Calls for High-Urgency Escalations and Blue-Collar Shift Confirmations

SMS messages are easily missed during emergencies or urgent shift replacements. In Master HRMS, leverage ClickSend's multi-language Voice Call engine for critical incident alerts (factory safety closures, urgent on-call shift fills) and automated interview reminders in the candidate's preferred language.
