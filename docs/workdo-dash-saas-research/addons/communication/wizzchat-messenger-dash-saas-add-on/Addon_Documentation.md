# WizzChat Messenger — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/wizzchat-messenger-module-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | WizzChat Messenger – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage WizzChat Messenger integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/wizzchat-messenger-module-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WizzchatMessenger |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 458 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Account, LMS, Support Ticket, Appointment, Procurement |
| **Detected UI Actions** | Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Configuration begins in the external WizzChat portal, where an admin logs in, navigates to Settings > Installation > Chat Widget, and copies the provided Embed code script. Returning to WorkDo Dash SaaS Company login > Settings > WizzChat Messenger Settings, the admin enables the WizzChat Messenger master toggle, pastes the embed script into the designated field, enables toggle buttons for the specific add-ons where messaging should appear (such as LMS, Support Ticket, Appointment, or Procurement), and clicks Save Changes. Once saved, Dash SaaS injects the WizzChat launcher into all toggled add-on pages, enabling real-time customer support inquiries and staff messaging directly inside the active ERP workflow.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Log In to WizzChat Dashboard > Settings > Installation"] --> B["Copy Chat Widget Embed Script"]
  B --> C["Open Dash SaaS Settings > WizzChat Messenger Settings"]
  C --> D["Enable WizzChat Toggle & Paste Embed Script"]
  D --> E["Toggle Target Add-Ons: LMS, Support, Appointment, Procurement"]
  E --> F["Click Save Changes to Activate Integration"]
  F --> G["Render Embedded WizzChat Widget on Enabled Pages"]
  G --> H["Conduct Real-Time Customer & Team Chat Sessions"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Embed Code Configuration | Admin enables WizzChat toggle, pastes the Embed code snippet, selects target add-ons, and clicks Save Changes | Persists the embed script and module-level activation bitmask in Company Settings | Displays Save Changes confirmation and activates WizzChat widget rendering on selected modules |
| Module-Gated Widget Injection | Staff member or customer opens an enabled module (e.g., Appointment booking or Procurement portal) | Checks whether WizzChat Messenger is enabled globally and specifically toggled on for the active route/add-on | Loads the WizzChat floating chat launcher cleanly in the page corner while suppressing it on untoggled modules |
| Live Messaging Session | User opens the embedded WizzChat widget and posts a message to support or a team channel | Routes real-time messages over WizzChat's messaging backend and preserves conversation history under the WizzChat workspace | Streams instant bidirectional replies and unread badge notifications inside the Dash SaaS browser tab |
| Per-Module Toggle Adjustment | Admin turns off WizzChat for a specific add-on (e.g., Procurement) and saves | Updates per-module configuration flags in tenant settings | Immediately stops injecting the WizzChat embed script on that module without affecting other enabled modules |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Wizzchat Messenger Add-On is a live chat communication integration tool designed to connect your business platform with Wizzchat messaging services. This Add-On enables real-time customer communication through a live chat widget that appears on your platform, allowing users and customers to reach out for support or information instantly. The system integrates seamlessly with multiple business management Add-Ons including LMS, Support Ticket systems, Hotel Management, Booking Systems, and many other business applications. This integration reduces wait times for customer service and creates a more efficient communication experience by enabling support agents to engage in real-time one-on-one conversations directly through the live chat functionality.

### How To Install The Add-On?

To Set Up the WizzChat Messenger Add-On, you can follow this link: Setup Add-On.

### How To Use the WizzChat Messenger Add-On?

- To configure the Wizzchat Messenger Add-On, begin by visiting the official Wizzchat website and logging in to your existing account using your credentials. Once logged in, navigate to the Dashboard, then proceed to the Account section from the bottom of the sidebar menu.
- Within the settings, click on the “Installation” option to locate the configuration panel for the Chat Widget. Here, you will find a snippet of code labeled as the Embed code. Copy the Wizz Chat Script in this carefully, as it is required for the integration process.

- **UI Screenshot:** `wizzchat-messenger-dash1.webp` — wizzchat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash1.webp))

- After purchasing the Wizzchat Messenger Add-On in your company login, go to the Settings page in your sidebar. Click on “Settings” and then locate the “Wizzchat Messenger Settings” section to begin the configuration process. When you click on Wizzchat Messenger Settings, the configuration section will appear, where you can set up the integration.
- Once you enable the WizzChat Messenger toggle, paste the previously copied Script from the Embed code into the designated field. Enable the toggle button for the specific Add-Ons you want to integrate with the Wizzchat Messenger functionality.

- **UI Screenshot:** `wizzchat-messenger-dash2.webp` — wizzchat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash2.webp))

The system supports integration with 29 different Add-Ons:

- Bookings
- Appointment
- Cleaning Management
- Requests
- Internal Knowledge (KB)
- Feedback
- Beauty Spa Management
- Courier Management
- Recruitment
- CMMS
- Property Management
- Form Builder
- Resume Builder
- VCard
- LMS
- Support Ticket
- Restaurant Menu
- Hotel&Room Management
- Childcare Management
- Waste Management
- Mobile Service Management
- Tour & Travel Management
- Events Management
- Laundry Management
- Parking Management
- Queue Management
- RoadMap Central
- Vehicle Booking Management
- Procurement

- After selecting your desired integrations and entering the embed code Script, click “Save Changes” to apply all changes. Once the code is successfully saved, the Wizzchat Messenger feature will be activated across your entire platform.

- **UI Screenshot:** `wizzchat-messenger-dash3.webp` — wizzchat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash3.webp))

- Your users and customers will immediately see the live chat widget, allowing them to reach out for support or information anytime they need assistance. This setup enables your support agents to engage in direct one-on-one conversations through the chat system, creating a more efficient customer service experience with reduced response times.

- **UI Screenshot:** `wizzchat-messenger-dash4.webp` — wizzchat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 7 product screenshots and 4 documentation screenshots (added in v4.4), the administrative UI consists of a compact Settings card inside Company Settings containing the master enable switch, a script embed input box, a checklist of per-add-on toggles, and a Save Changes button, while operational screens show the persistent WizzChat overlay widget.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use the WizzChat Messenger Add-On? | `wizzchat-messenger-dash1.webp` | wizzchat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash1.webp) |
| 2 | How To Use the WizzChat Messenger Add-On? | `wizzchat-messenger-dash2.webp` | wizzchat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash2.webp) |
| 3 | How To Use the WizzChat Messenger Add-On? | `wizzchat-messenger-dash3.webp` | wizzchat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash3.webp) |
| 4 | How To Use the WizzChat Messenger Add-On? | `wizzchat-messenger-dash4.webp` | wizzchat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wizzchat-messenger-dash/wizzchat-messenger-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.4** (July 19th 2024) [Added]: Add-on : WizzChat Messanger Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Eliminate Raw Script Injection via Structured Workspace Key & CSP Whitelisting

Replace pasting arbitrary raw HTML/JS embed snippets with a structured WizzChat App/Widget Key input rendered via an allowlisted script loader and signed identity JWT, mitigating Stored XSS and session hijacking risks inside privileged ERP pages.

### 6.2 [Master HRMS Integration] Unified Native Internal HR Chat vs External Visitor Widget Separation

Separate external visitor live-chat (for Careers/Vendor portals) from internal employee messaging in Master HRMS by synchronizing HR department rosters, reporting lines, and out-of-office/leave statuses automatically so teammates see when a colleague is on approved leave.

### 6.3 [Architecture & API] Webhook Archival & Entity-Bound Chat Rooms

Add webhook ingestion from WizzChat to archive support/procurement conversations locally for audit retention and allow auto-creating contextual chat rooms tied to specific Support Tickets, Purchase Orders, or HR Onboarding cases.

### 6.4 [UX & UI] Conflict Detection with Co-Installed Messengers & Unread Header Indicator

Detect if another chat overlay add-on (like Tawk.to Messenger) is simultaneously enabled on the same module to prevent overlapping bottom-right chat bubbles, and surface live unread message counts in the top ERP navbar.
