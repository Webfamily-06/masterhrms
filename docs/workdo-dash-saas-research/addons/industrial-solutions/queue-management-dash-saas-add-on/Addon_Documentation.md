# Queue Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/queue-management-documentation-for-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Queue Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage queues, tokens, and customer flow operations in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/queue-management-documentation-for-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=QueueManagement |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 1339 words |
| **Embedded Workflow Screenshots** | 12 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Save Changes, Download, Print, Create, Edit, Delete, Filter, View |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Queue Management Settings (Color, Brand, Home Page, Booking Page, and Ticket Page Settings) to white-label the public portal, followed by creating active services with token prefixes, start numbers, and dynamic custom form fields in Manage Services, and defining service desks in Manage Counters. Daily operations run simultaneously on two surfaces: customers open the public user-slug URL, choose an active service, submit the dynamic intake form, and receive an encrypted downloadable/printable ticket card with custom waiting instructions; meanwhile, staff launch a service-to-counter binding in Manage Calls to enter the live Call Interface and cycle tickets through Call, Recall, Serve, or No Show. All ticket transitions aggregate into Manage Tickets (Reports) and refresh dashboard KPI cards and 6-month performance charts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Brand, Colors, Services & Counters"] --> B["Bind Service to Counter in Manage Calls"]
  B --> C["Customer Submits Dynamic Portal Intake Form"]
  C --> D["Generate Encrypted Token with Download/Print"]
  D --> E["Staff Operates Call Console (Call / Recall)"]
  E --> F{"Service Outcome"}
  F -->|"Completed"| G["Mark Served & Log Service Duration"]
  F -->|"Absent"| H["Mark No Show & Update Ticket Reports"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Frontend Theme & Portal Publishing | Administrator updates Color, Brand, Home, Booking, or Ticket Page Settings and clicks Save Changes | Persists CSS color tokens, logo/favicon assets, hero copy, and section visibility toggles to tenant portal config | Immediately re-themes public banners, service cards, form processing labels, and ticket Download/Print/New Ticket buttons |
| Public Dynamic Intake & Token Generation | Visitor selects an active service on the public portal and submits custom fields and file uploads | Validates required dynamic fields, increments the service token sequence from its configured Start Number with Prefix, and encrypts ticket reference | Renders the branded digital Ticket Page with token number, custom instructions, and enabled Download/Print/New Ticket actions while queueing the entry as Waiting |
| Call Console Launch & Next Ticket Dispatch | Counter staff binds a Service and Counter in Manage Calls and clicks Call or Recall | Dequeues the highest-priority Waiting ticket for that service, binds it to the active counter, and initiates service duration timer | Displays active token and submitted customer details in the Call Interface and logs the active call row in Manage Calls |
| Ticket Completion or No-Show Marking | Staff clicks Serve or marks a recalled customer as No Show in the Call Interface | Stops service duration clock, computes wait and service elapsed times, and updates ticket state | Updates Dashboard KPI counters (Total Served / Total Waiting / Total No Show) and persists final status in Manage Tickets (Reports) |
| Ticket Audit & Reporting Review | Supervisor filters Manage Tickets by Status (Served, No Show, Waiting) and opens View | Queries joined Services, Counters, Calls, and Queue Entries datasets with custom field attachments | Displays full ticket metadata, custom form values, uploaded files, and wait/service metrics for SLA analysis |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Queue Management is a comprehensive solution designed to streamline customer flow and service delivery in waiting environments. This system helps businesses organize queues efficiently, manage service points, track customer wait times, and generate detailed performance reports. With an intuitive dashboard and easy-to-use Add-Ons, Queue Management empowers staff to provide faster service while collecting valuable data on operational efficiency.

### How To Install The Add-On?

To Set Up the Queue Management System Add-On you can follow this link: Setup Add-On.

### How To Use The Queue Management Add-On?


#### Queue Management Dashboard

- The Queue Management Dashboard acts as the main control center of the system and provides a clear overview of overall queue activity. At the top of the dashboard, you will find the Queue Page Link, which can be copied and shared or used to generate a QR code. This link directs customers to the frontend queue page where they can select services and generate tickets using the user-specific URL.
- Below this, summary cards display key statistics including Total Tickets, Total Served, Total Waiting, and Total No Show, giving instant visibility into current queue status. The dashboard also includes a Monthly Progress Chart showing Served, No Show, and Waiting ticket counts for the last six months, helping administrators analyze trends and service performance over time. A Recent Items section is available for future use and expansion.

- **UI Screenshot:** `queue-management-dash1.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash1.webp))

### Queue Management Settings


#### Color Settings

- In the Color Settings area, administrators can set theme colors such as Primary Color, Secondary Color, Background Color, text colors, and status colors including Success, Warning, and Danger. Colors can be entered manually using color codes or selected from available presets like Default, Green, Blue, Purple, or Orange.

- **UI Screenshot:** `queue-management-dash2.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash2.webp))

- After clicking Save Changes, the selected colors are automatically applied across the frontend, including banners, service cards, buttons, backgrounds, and status indicators, ensuring a consistent and branded user experience.

- **UI Screenshot:** `queue-management-dash3.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash3.webp))

#### Brand Settings

- In the Brand Settings section, you can set the basic identity of your Queue Management system by entering the Site Title, uploading the Favicon for the header, and adding the Copyright Text for the footer.

- **UI Screenshot:** `queue-management-dash4.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash4.webp))

- Once the details are saved, the Site Title and Favicon are displayed on the frontend header, while the Copyright Text automatically appears in the footer section on all frontend pages.

#### Home Page Settings

- The Hero section is the top banner of the home page and is used to introduce the queue system. From the backend, you can enable or disable this section, enter a main title and subtitle, add a short description, and upload a banner image. After saving, these details are automatically shown at the top of the frontend home page. This section helps users quickly understand the purpose of the queue system and guides them to start the process without confusion.
- The Services section displays all available queue services. These services are managed from the Manage Services module in the backend, and only services marked as active are shown on the frontend. Each service appears as a card with its name, icon, and description. When a user clicks on a service, they are redirected to the booking page where the service-specific form and custom fields are displayed. This flow ensures that services are centrally managed from the backend while providing users with a clear and simple way to select a service and generate their queue ticket on the frontend.

- **UI Screenshot:** `queue-management-dash5.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash5.webp))

#### Booking Page Settings

- When you change the Booking Page settings (Hero title, subtitle, image, form button text, processing text, enable/disable options) and click Save Changes, those values are stored in the database as frontend configuration for the booking page. On the frontend Booking / Ticket page, the system fetches these saved settings and uses them while rendering the page.
- section shows the saved title, subtitle, and image, and it appears or hides based on the enable option. The Form section displays using the saved button text and processing text, and it is shown only if the form is enabled. In short, the admin settings act as dynamic content, and the frontend reads this stored data and displays the updated design and text immediately without changing frontend code.

- **UI Screenshot:** `queue-management-dash6.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash6.webp))

#### Ticket Page Settings

- The Ticket Page Settings allow the administrator to store content for the frontend ticket page. When the Hero Section is enabled and the title, image, and description are saved, this information is automatically displayed at the top of the frontend ticket page as a banner with the entered text and image. If the Hero Section is disabled, it will not appear on the frontend.
- When the Ticket Display section is enabled and the title and subtitle are saved, these values are shown above the digital ticket on the frontend. The ticket card then displays the generated token and related booking details. If this section is disabled, the ticket heading and ticket details are hidden from the frontend ticket page.
- When the Instructions section is enabled, the saved instruction title and all added instruction messages are displayed below the ticket as a list. Any instruction added from the backend is shown exactly as entered on the frontend after saving. If disabled, no instructions are shown.
- When the Action Buttons section is enabled and the button texts and icons are saved, the Download, Print, and New Ticket buttons appear below the ticket on the frontend. The button labels and icons are shown exactly as configured. If this section is disabled, no action buttons are displayed on the frontend ticket page.

- **UI Screenshot:** `queue-management-dash7.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash7.webp))

#### Manage Services

- To create a new service, click the Create button on the Manage Services page. Enter the Name, Description, select an Icon, set the Prefix, define the Start Number, and choose the Status as Active or Inactive. These settings control how tickets are generated and displayed for this service.
- You can add Custom Fields by clicking the Add Field button. Enter the Label, select the Type, add a Placeholder, mark it as Required if needed, and define Options for Select, Radio, or Checkbox field types. Click Save to create the service.

- **UI Screenshot:** `queue-management-dash8.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash8.webp))

- The list page displays services with columns Name, Prefix, Start Number, and Status. In the Actions column, click Edit to modify service details or Delete to remove the service. These services are used across ticket generation, calls, reports, and are displayed on the frontend Home page for customer selection.

- **UI Screenshot:** `queue-management-dash9.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash9.webp))

#### Manage Counters

- To create a new counter, click the Create button on the Manage Counters page. Enter the Counter Name and click Save. Counters represent service desks or service points where tickets are called and served.
- The list page shows all counters with columns Name. From the Actions column, you can click Edit to update the counter name or Delete to remove the counter. Counters are used in the Manage Calls module and are directly linked to queue entries and ticket serving.

- **UI Screenshot:** `queue-management-dash10.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash10.webp))

#### Manage Calls

- To create a new call setup, click the Create button on the Manage Calls page. Select a Service from the services module and select a Counter from the counters module, then click Save.
- After creation, you are redirected to the Call Interface page. On this page, you can use the Call button to call the next ticket, Recall to recall the current ticket, Serve to mark the ticket as served, or No Show to mark it as no show. The interface displays the current ticket and next ticket information in real time.
- The list page shows call records with columns Token, Service, Counter, Service Time, and Status, reflecting live queue activity. In the actions column click Delete to remove the call record.

- **UI Screenshot:** `queue-management-dash11.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash11.webp))

#### Manage Tickets (Reports)

- The Manage Tickets module provides reporting and tracking for all generated tickets. This page is mainly used for monitoring and reviewing queue performance rather than creating records.
- The list page includes a Filter button and displays tickets with columns Token, Service, and Status (Served, No Show, or Waiting).
- In the Actions column, click View to see detailed ticket information or Delete to remove a ticket record. This module depends on data from Services, Counters, Calls, and Queue Entries and helps administrators analyze queue efficiency and customer flow.

- **UI Screenshot:** `queue-management-dash12.webp` — queue management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash12.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (12 screenshots)

> [!TIP]
> **Visual UX Review:** Across 12 product screenshots and 12 documentation images (enhanced in v8.7 for responsive layouts and RTL), the UI balances a visual theme-customizer panel (five dedicated Settings tabs with live color pickers and section toggles) with operational tables and a focused single-screen Call Interface featuring prominent Call, Recall, and Serve action controls. The public booking flow cleanly renders service cards, dynamic intake forms, and a crisp printable digital ticket card.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Queue Management Dashboard | `queue-management-dash1.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash1.webp) |
| 2 | Color Settings | `queue-management-dash2.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash2.webp) |
| 3 | Color Settings | `queue-management-dash3.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash3.webp) |
| 4 | Brand Settings | `queue-management-dash4.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash4.webp) |
| 5 | Home Page Settings | `queue-management-dash5.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash5.webp) |
| 6 | Booking Page Settings | `queue-management-dash6.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash6.webp) |
| 7 | Ticket Page Settings | `queue-management-dash7.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash7.webp) |
| 8 | Manage Services | `queue-management-dash8.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash8.webp) |
| 9 | Manage Services | `queue-management-dash9.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash9.webp) |
| 10 | Manage Counters | `queue-management-dash10.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash10.webp) |
| 11 | Manage Calls | `queue-management-dash11.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash11.webp) |
| 12 | Manage Tickets (Reports) | `queue-management-dash12.webp` | queue management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/queue-management-dash/queue-management-dash12.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 20 June 2024 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Queue Management Add-on : Queue Management Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Queue Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] WebSocket/SSE TV Lobby Display & SMS/WhatsApp Proximity Alerts

The Call Interface updates live for staff, but the add-on lacks a dedicated read-only Lobby Display Screen mode with text-to-speech chimes and automated SMS/WhatsApp alerts notifying customers when they are 2 positions away from being called.

### 6.2 [Workflow & Automation] Multi-Service Counter Routing, Ticket Transfer & Priority Lanes

Manage Calls currently binds one Service to one Counter statically. Support multi-skill counters serving multiple queues, warm ticket transfers between counters (e.g., Reception -> Cashier -> Document Pickup), and VIP/priority ticket rules.

### 6.3 [UX & UI] Real-Time Estimated Wait Time (EWT) & Daily Sequence Reset

Display rolling Estimated Wait Time on public service cards based on recent average service duration and active counters, and add configurable automatic midnight reset for auto-incrementing token sequences so counters restart at Prefix-001 daily.

### 6.4 [Security & Compliance] Kiosk Rate-Limiting, Captcha & PII Retention Purge

Because public intake forms collect phone numbers, emails, and file uploads without authentication, add Turnstile/rate-limiting against token flooding and scheduled PII anonymization on older Served/No Show tickets while preserving aggregate SLA counts.

### 6.5 [Master HRMS Integration] Agent Shift Scheduling & Counter Productivity KPIs

Link Manage Counters directly to Master HRMS employee profiles and active shift attendance so counter opening/closing tracks agent break times, average handle time (AHT), and served volume directly in HRMS performance evaluations.
