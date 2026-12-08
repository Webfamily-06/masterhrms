# Rocket Chat — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/rocket-chat-add-on-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Rocket.Chat – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Rocket.Chat integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/rocket-chat-add-on-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RocketChat |
| **Documented Sections** | 38 |
| **Documentation Word Count** | 589 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, POS, Project, Taskly, Sales, Invoice, Retainer, Contract, Webhook, Workflow, Zoom, Appointment, Lead, Deal |
| **Detected UI Actions** | Assign, Generate, Create, Schedule, Convert |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on the organization's Rocket.Chat server by creating an Incoming Webhook integration and obtaining its Webhook URL. Inside Dash SaaS under Settings -> Rocket Chat, the admin enters the Rocket Chat Webhook URL and configures Additional Settings—setting a Link Title, clickable Add Link URL, and Logo Type (choosing Avatar to upload a custom bot avatar image). Next, the admin toggles notifications on/off across the 18 supported module groups and optionally customizes alert message phrasing per language (for example, tailoring Create User or Visitor Management messages). Whenever an enabled event fires—such as a New Visitor check-in, New Candidate application, Fix Equipment audit, or Taskly milestone—Dash SaaS POSTs a branded JSON payload (with avatar and link attachment) to the Rocket.Chat webhook for immediate team visibility across desktop and mobile.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Incoming Webhook in Rocket Chat Server"] --> B["Open Settings Rocket Chat in Dash SaaS"]
  B --> C["Configure Webhook URL Link Title URL and Custom Avatar"]
  C --> D["Customize Language-Wise Templates and 18 Module Toggles"]
  D --> E["ERP Recruitment or Visitor Event Fires"]
  E --> F["Render Localized Message with Branded Avatar and Link"]
  F --> G["POST Payload to Rocket Chat Incoming Webhook"]
  G --> H["Branded Alert Appears Across Rocket Chat Clients"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Webhook & Visual Branding Setup | Admin enters Rocket Chat Webhook URL, sets Link Title, Add Link URL, selects Logo Type -> Avatar, uploads an Avatar Image, and saves | Stores webhook endpoint, uploads and persists custom avatar asset URL, and saves attachment link metadata | Confirms saved Rocket Chat configuration ready to emit branded webhook cards |
| Language-Wise Template Customization | Admin edits an event's message text for a specific language (e.g., Create User in English or Spanish) and enables its toggle | Persists locale-keyed notification template strings alongside the event active flag | Subsequent notifications resolve and dispatch the customized wording matching the workspace/user locale |
| Recruitment, Taskly & Fix Equipment Alert | Staff logs a New Candidate, schedules an Interview, creates a Taskly Bug, or logs a Fix Equipment Audit | Event listener renders the localized template, attaches the configured Avatar URL and clickable Link Title/URL, and POSTs to Rocket.Chat | Branded notification appears instantly in the linked Rocket.Chat channel on desktop and mobile |
| Front-Desk Visitor & Appointment Alert | Reception registers a New Visitor or updates an Appointment Status | Dispatches a real-time Rocket.Chat webhook alert using the configured workspace channel endpoint | Notifies hosts immediately inside Rocket.Chat so visitors are greeted promptly |
| Self-Hosted SSL/Firewall Reachability Failure | Dash SaaS attempts to POST to an on-premise Rocket.Chat server with an expired self-signed certificate or IP firewall block | HTTP client fails TLS handshake or times out; exception is caught non-blockingly so the ERP save succeeds | Dash SaaS record saves normally while the Rocket.Chat message is dropped without an admin error banner |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Rocket.Chat notifications are essential for seamless team communication and timely updates. They deliver real-time alerts about tasks, invoices, user activity, and more. With customizable settings and smooth integration with Add-Ons like New Task Assign and Invoice, Rocket.Chat keeps teams informed, collaborative, and efficient in any workflow. Notifications can be personalized based on channels, users, and triggers to ensure the right people receive the right updates at the right moment. With support for emojis, avatars, and rich formatting, these messages are informative, visually engaging, and easy to follow.

### How To Install the Add-On?

To Set Up the Rocket Chat Add-On, you can follow this link: Setup Add-On.

### How to use the Rocket Chat Add-On?


#### 1. Access Settings

- After purchasing, go to Settings and find Rocket Chat under it.

#### 2. Configure Webhook

- On that page, you have to enter the Rocket Chat Webhook URL, with the help of which you can send messages via Rocket Chat.

#### 3. Additional Settings

- Link Title: Set the name of the link in the message.
- Add Link: Enter the actual clickable URL.
- Select Logo Type:
  - Avatar → Enables “Upload Avatar Image” and allows you to upload a custom avatar image.
  - Emoji → Enables an emoji input (e.g., : rocket:).
- Preview Image Toggle:
  - ON → Allows you to upload an image to include in messages.
  - OFF → No image preview in messages.
- Upload Options:
  - Upload Preview Image: Appears if the Preview toggle is ON.
  - Upload Avatar Image: Only if Logo Type is set to Avatar.

#### 4. Generate API Credentials

- Follow this guide: https://workdo.io/documents/how-to-generate-the-credentials-from-rocketchat/

#### 5. Enable Notifications for Add-Ons

- After you do this, you get a chance to choose the notification settings. Here is the way you can enable or disable the notifications of the various Add-Ons.

- **UI Screenshot:** `rocket-chat-dash1.webp` — rocketchat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rocket-chat-dash/rocket-chat-dash1.webp))

- You can customize notification messages language-wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `rocket-chat-dash2.webp` — rocketchat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rocket-chat-dash/rocket-chat-dash2.webp))

- For example: If you enable the create user setting from General, then the notification via Rocket Chat will be sent to that particular user when the user is created.

#### General

- Create User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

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

#### Hrm

- New Award

#### Lead

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Recruitment

- New Candidate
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

#### Taskly

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Training

- New Trainer

#### Zoom Meeting

- New Zoom Meeting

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
- New Licence
- New Fix Equipment Location
- New Maintenance

#### Visitor Management

- New Visitor

#### WordPress (WooCommerce)

- New Product

#### School

- New Admissions
- New Parents
- New Students
- New Homework
- New Subject
- New Time Table

#### Cleaning Management

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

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
- Convert To Modal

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


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 6 product images and 2 documentation screenshots, Rocket Chat stands out among the webhook notification add-ons by extending the standard System Settings card with visual branding controls (Link Title, Add Link, Logo Type selector with Upload Avatar Image) and language-wise message template editors above the 18-module toggle matrix. Notably, despite the marketing intro mentioning file sharing and managing conversations inside Dash SaaS, the technical documentation clarifies that the actual implementation is an outbound Incoming Webhook notification engine rather than an embedded bidirectional Rocket.Chat client.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enable Notifications for Add-Ons | `rocket-chat-dash1.webp` | rocketchat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rocket-chat-dash/rocket-chat-dash1.webp) |
| 2 | 5. Enable Notifications for Add-Ons | `rocket-chat-dash2.webp` | rocketchat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rocket-chat-dash/rocket-chat-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 07 February 2025 | **Last Update:** 06 May 2026
- **Tracked Releases in Master Changelog:** 1
- **v5.9** (February 19th 2025) [Added]: Add-on : Rocket Chat Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Dynamic Deep-Link URLs & Rocket.Chat REST API Channel/DM Routing

Instead of attaching one static Add Link URL to every alert, dynamically inject the exact record deep-link (e.g., /recruitment/candidates/42) per event, and support Rocket.Chat REST API auth (X-Auth-Token + X-User-Id) to route alerts into department-specific private rooms or direct user DMs.

### 6.2 [UX & UI] Align Product Expectations & Add Embedded Live-Chat / Test Webhook Button

Eliminate the gap between marketing copy (sending messages/files inside Dash) and webhook-only docs by either adding an optional embedded Rocket.Chat iframe SSO panel or clearly framing the settings screen with a live Rocket.Chat message preview and Send Test Webhook diagnostics button.

### 6.3 [Workflow & Automation] Expand HRM Event Coverage & Interactive Action Buttons

Rocket.Chat's HRM group currently only documents New Award (omitting Payslips, Leave Approve/Reject, and Rotas); bring full HRM lifecycle parity and utilize Rocket.Chat's attachment action buttons to allow quick approval handoffs.

### 6.4 [Security & Compliance] Custom CA Certificate Trust & Webhook Secret Validation for On-Premise Deployments

Because Rocket.Chat is frequently self-hosted behind corporate VPNs or private PKI, support custom CA trust configuration, explicit outbound timeout limits, and signed webhook headers with retry queuing for transient on-premise network blips.

### 6.5 [Master HRMS Integration] Sovereign Enterprise HR Communications & Visitor Arrival Pings

Position Rocket.Chat inside Master HRMS as the premier air-gapped / data-sovereign team notification channel for defense, healthcare, and public-sector employers—delivering localized HR onboarding milestones, direct visitor-arrival DMs to host employees, and automated IT/Fix Equipment asset handoff alerts.
