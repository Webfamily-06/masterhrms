# Queue Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Queue Management |
| **Full Marketplace Title** | Queue Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Queue Management System for Token and Counter Control |
| **Slug / Product ID** | `queue-management-dash-saas-add-on` (WP ID: `14576`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #157 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 24 sales · 4.3/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 20 June 2024 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/queue-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/queue-management-documentation-for-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=QueueManagement |
| **Captured Media Assets** | 12 Product Images · 12 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 1339 Words |

---

## 2. Core Add-On Function

The Queue Management Add-On transforms walk-in waiting rooms across clinics, banks, municipal service desks, and retail centers into a branded, digital-first token and counter dispatch system. Administrators configure unlimited services with custom dynamic intake forms, token prefixes, and counter assignments while customers self-register via a responsive white-labeled web portal to download or print encrypted queue tickets. Real-time call consoles track waiting times, active calls, recalls, service durations, and no-shows to eliminate lobby bottlenecks.

### Primary Roles & Actors
- **Queue Operations Supervisor**
- **Counter Service Representative**
- **Walk-In Customer / Visitor**
- **Workspace Brand Administrator**

### Key Functional Capabilities
- Live Queue Dashboard displaying Total Tickets, Total Served, Total Waiting, Total No Show cards, 6-month historical trend charts, and dynamic user-slug public queue URL
- Complete White-Label Frontend Customizer covering Color Settings (primary, secondary, background, status tokens), Brand Settings, Home Page Hero/Services, Booking Page, and Ticket Page instructions/action buttons
- Unlimited Service Management featuring configurable token prefixes, auto-incrementing start numbers, active/inactive toggles, and a 6-type Dynamic Form Builder (text, email, number, telephone, textarea, select/radio plus secure file uploads)
- Counter Management & Call Setup linking specific Services to physical service desks for structured staff operations
- Live Call Interface supporting Call Next, Recall, Serve, and No Show actions with real-time queue progression and service time capture
- Ticket Reports Console exposing searchable, filterable history of all Served, Waiting, and No Show tickets along with custom field payloads and wait-time analytics

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Setup begins in Queue Management Settings (Color, Brand, Home Page, Booking Page, and Ticket Page Settings) to white-label the public portal, followed by creating active services with token prefixes, start numbers, and dynamic custom form fields in Manage Services, and defining service desks in Manage Counters. Daily operations run simultaneously on two surfaces: customers open the public user-slug URL, choose an active service, submit the dynamic intake form, and receive an encrypted downloadable/printable ticket card with custom waiting instructions; meanwhile, staff launch a service-to-counter binding in Manage Calls to enter the live Call Interface and cycle tickets through Call, Recall, Serve, or No Show. All ticket transitions aggregate into Manage Tickets (Reports) and refresh dashboard KPI cards and 6-month performance charts.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Frontend Theme & Portal Publishing | Administrator updates Color, Brand, Home, Booking, or Ticket Page Settings and clicks Save Changes | Persists CSS color tokens, logo/favicon assets, hero copy, and section visibility toggles to tenant portal config | Immediately re-themes public banners, service cards, form processing labels, and ticket Download/Print/New Ticket buttons |
| Public Dynamic Intake & Token Generation | Visitor selects an active service on the public portal and submits custom fields and file uploads | Validates required dynamic fields, increments the service token sequence from its configured Start Number with Prefix, and encrypts ticket reference | Renders the branded digital Ticket Page with token number, custom instructions, and enabled Download/Print/New Ticket actions while queueing the entry as Waiting |
| Call Console Launch & Next Ticket Dispatch | Counter staff binds a Service and Counter in Manage Calls and clicks Call or Recall | Dequeues the highest-priority Waiting ticket for that service, binds it to the active counter, and initiates service duration timer | Displays active token and submitted customer details in the Call Interface and logs the active call row in Manage Calls |
| Ticket Completion or No-Show Marking | Staff clicks Serve or marks a recalled customer as No Show in the Call Interface | Stops service duration clock, computes wait and service elapsed times, and updates ticket state | Updates Dashboard KPI counters (Total Served / Total Waiting / Total No Show) and persists final status in Manage Tickets (Reports) |
| Ticket Audit & Reporting Review | Supervisor filters Manage Tickets by Status (Served, No Show, Waiting) and opens View | Queries joined Services, Counters, Calls, and Queue Entries datasets with custom field attachments | Displays full ticket metadata, custom form values, uploaded files, and wait/service metrics for SLA analysis |


---

## 5. Changelog & Version History

- **Published:** 20 June 2024 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Queue Management Add-on : Queue Management Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Queue Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] WebSocket/SSE TV Lobby Display & SMS/WhatsApp Proximity Alerts**
   The Call Interface updates live for staff, but the add-on lacks a dedicated read-only Lobby Display Screen mode with text-to-speech chimes and automated SMS/WhatsApp alerts notifying customers when they are 2 positions away from being called.

2. **[Workflow & Automation] Multi-Service Counter Routing, Ticket Transfer & Priority Lanes**
   Manage Calls currently binds one Service to one Counter statically. Support multi-skill counters serving multiple queues, warm ticket transfers between counters (e.g., Reception -> Cashier -> Document Pickup), and VIP/priority ticket rules.

3. **[UX & UI] Real-Time Estimated Wait Time (EWT) & Daily Sequence Reset**
   Display rolling Estimated Wait Time on public service cards based on recent average service duration and active counters, and add configurable automatic midnight reset for auto-incrementing token sequences so counters restart at Prefix-001 daily.

4. **[Security & Compliance] Kiosk Rate-Limiting, Captcha & PII Retention Purge**
   Because public intake forms collect phone numbers, emails, and file uploads without authentication, add Turnstile/rate-limiting against token flooding and scheduled PII anonymization on older Served/No Show tickets while preserving aggregate SLA counts.

5. **[Master HRMS Integration] Agent Shift Scheduling & Counter Productivity KPIs**
   Link Manage Counters directly to Master HRMS employee profiles and active shift attendance so counter opening/closing tracks agent break times, average handle time (AHT), and served volume directly in HRMS performance evaluations.
