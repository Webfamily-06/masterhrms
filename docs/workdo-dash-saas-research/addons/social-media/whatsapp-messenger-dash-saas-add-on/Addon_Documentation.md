# WhatsApp Messenger — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/whatsapp-messenger-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | WhatsApp Messenger – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage WhatsApp Messenger integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/whatsapp-messenger-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WhatsAppMessenger |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 396 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | WhatsApp, LMS, Support Ticket, Appointment, Procurement |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup is completed in seconds: after installing the add-on, the administrator opens Settings -> WhatsApp Messenger Settings, flips the WhatsApp Messenger toggle on, enters the official WhatsApp Contact Number, and saves. Once enabled, Dash SaaS injects the WhatsApp Messenger chat widget across the 29 supported public/portal add-ons (such as LMS course storefronts, Movie & TV Studio pages, Courier tracking portals, or Support Ticket portals). When a visitor clicks the floating WhatsApp widget on any supported page, the widget initiates a direct WhatsApp chat session addressed to the configured contact number, routing the user straight to the support team's WhatsApp client for real-time one-on-one resolution.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Admin Opens Settings WhatsApp Messenger"] --> B["Enable Toggle and Enter WhatsApp Contact Number"]
  B --> C["Save Configuration Across 29 Supported Add-Ons"]
  C --> D["Visitor Browses Storefront or Portal Page"]
  D --> E["Floating WhatsApp Chat Widget Renders"]
  E --> F["Visitor Clicks Widget to Initiate Chat"]
  F --> G["Redirects to WhatsApp Web or Mobile App Thread"]
  G --> H["Support Team Resolves Query One-on-One"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Widget Activation | Admin turns on the WhatsApp Messenger toggle, inputs the business WhatsApp Contact Number, and saves settings | Stores the contact phone number and active widget flag in tenant configuration shared across public storefront layouts | Confirms settings saved and immediately injects the floating WhatsApp widget into enabled vertical add-ons |
| Cross-Portal Widget Injection | End user loads a public or portal page belonging to one of the 29 supported add-ons (e.g., LMS, Childcare, Movie & TV Studio, Courier) | Layout template checks whether WhatsApp Messenger is active for the workspace and renders the floating chat button bound to the stored contact number | Displays an interactive WhatsApp chat launcher anchored to the viewport corner |
| Customer Chat Launch | Visitor clicks the WhatsApp Messenger widget icon (and optionally submits an opening message) | Constructs a deep link (wa.me / api.whatsapp.com/send) targeting the configured business WhatsApp number | Opens WhatsApp mobile app or WhatsApp Web directly to a live one-on-one chat with the business support line |
| Widget Deactivation | Admin switches the WhatsApp Messenger toggle OFF in System Settings | Updates workspace flag so storefront/portal blade templates omit the widget partial | Removes the floating WhatsApp widget across all 29 integrated portals on next page load |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The WhatsApp Messenger Add-On is a communication integration tool designed to connect your business platform with WhatsApp messaging services. This Add-On enables direct customer communication through a chat widget that appears on your platform, allowing users and customers to reach out for support or information instantly. The system integrates seamlessly with multiple business management Add-Ons, including LMS, Support Ticket systems, Hotel Management, Booking Systems, and many other business applications. This integration reduces wait times for customer service and creates a more efficient communication experience by enabling support agents to engage in real-time one-on-one conversations directly through WhatsApp chat functionality.

### How to Install the Add-On?

To Set Up the WhatsApp Messenger Add-On, you can follow this link: Setup Add-On.

### How To Use the WhatsApp Messenger Add-On?

- To configure the WhatsApp Messenger Add-On, you need to have your WhatsApp contact number ready, as it is required for the integration process. After purchasing the WhatsApp Messenger Add-On in your company login, navigate to the Settings page in your sidebar.
- Click on “Settings” and then locate the “WhatsApp Messenger Settings” section to begin the configuration process. When you click on WhatsApp Messenger, the configuration section will appear, where you can set up the integration.
- Once you enable the WhatsApp Messenger toggle, enter your WhatsApp Contact Number into the designated field. This number will be used for all customer communications through the chat widget. Enable the toggle button for the specific Add-Ons you want to integrate with the WhatsApp Messenger functionality.

- **UI Screenshot:** `whats-app-messenger-dash1.webp` — whatsapp messenger ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whats-app-messenger-dash/whats-app-messenger-dash1.webp))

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
- vCard
- LMS
- Support Ticket
- Restaurant Menu
- Hotel & Room Management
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

- After selecting your desired integrations and entering your contact number, click “Save” to apply all changes. Once the configuration is successfully saved, the WhatsApp Messenger feature will be activated across your entire platform.
- Your users and customers will immediately see the chat widget interface, allowing them to reach out for support or information anytime they need assistance.
- This setup enables your support agents to engage in direct one-on-one conversations through the chat system, creating a more efficient customer service experience with reduced response times.

- **UI Screenshot:** `whats-app-messenger-dash2.webp` — whatsapp messenger ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whats-app-messenger-dash/whats-app-messenger-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product visuals and 2 documentation screenshots, the admin backend consists solely of a minimalist System Settings card containing an enable switch and a WhatsApp Contact Number text input. On the consumer-facing side across the 29 compatible modules, it manifests as a floating green WhatsApp chat launcher widget layered over storefront and portal pages. There are no documented screens for widget positioning, operating-hours schedules, multi-agent department routing, or pre-filled page-context greetings.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use the WhatsApp Messenger Add-On? | `whats-app-messenger-dash1.webp` | whatsapp messenger | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whats-app-messenger-dash/whats-app-messenger-dash1.webp) |
| 2 | How To Use the WhatsApp Messenger Add-On? | `whats-app-messenger-dash2.webp` | whatsapp messenger | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whats-app-messenger-dash/whats-app-messenger-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 31 May 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.3** (June 19th 2024) [Added]: Add-on : WhatsApp Messenger Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Widget Appearance Customizer, Operating Hours & Contextual Pre-Filled Messages

Add settings to customize widget corner placement, brand welcome bubble text, business operating hours (auto-switching to an offline leave-a-message form after hours), and dynamic page-URL pre-filled greetings (e.g., Hi, I have a question about Course/Order #123).

### 6.2 [Workflow & Automation] Multi-Department Agent Routing Selector

Allow configuring multiple WhatsApp numbers by department (Sales, HR Recruitment, Technical Support, Billing) so clicking the floating widget opens a compact agent card picker instead of funneling all 29 add-ons to a single personal phone.

### 6.3 [Architecture & API] Per-Module Visibility Matrix & Click-Conversion Analytics

Replace the all-or-nothing global toggle with per-addon visibility checkboxes across the 29 modules and fire click-telemetry events (referring page, add-on, timestamp) so managers can measure how many storefront visitors initiate WhatsApp chats.

### 6.4 [Security & Compliance] Phone Format Validation & Anti-Scraping Number Obfuscation

Enforce strict E.164 international phone validation on save and route clicks through a server-side redirect endpoint rather than exposing the raw business WhatsApp number directly in public HTML DOM attributes where spam bots harvest it.

### 6.5 [Master HRMS Integration] Careers Portal Recruiter Widget & Employee Self-Service HR Hotline

Embed a scoped WhatsApp Messenger widget on Master HRMS's public Careers & Job Application pages (pre-filled with the exact Job Requisition ID so candidates reach the assigned recruiter instantly) and inside the Employee Self-Service portal for urgent HR Helpdesk queries.
