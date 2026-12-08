# SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | SMS |
| **Full Marketplace Title** | SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | SMS Notification Integration for Business Event Alerts |
| **Slug / Product ID** | `sms-dash-saas-add-on` (WP ID: `10808`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #67 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 75 sales · 4.7/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 March 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SMS |
| **Captured Media Assets** | 7 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 57 Sections · 841 Words |

---

## 2. Core Add-On Function

Serves as a unified multi-provider event-driven SMS notification hub within WorkDo Dash SaaS, enabling companies to dispatch automated mobile alerts across 22+ business modules via a selectable gateway dropdown (such as Twilio and AWS SNS). It ensures critical transactional alerts—payslips, leave approvals, rota changes, invoices, support replies, and recruitment schedules—reach employees and customers instantaneously even without app or internet access.

### Primary Roles & Actors
- **Company Workspace Admin**
- **HR & Payroll Manager**
- **Operations / Rota Coordinator**
- **Employees & External Customers (SMS Recipients)**

### Key Functional Capabilities
- Master SMS Integration enable/disable toggle with multi-gateway provider selector (e.g., Twilio, AWS SNS) inside Settings > System Settings > SMS
- Provider credential binding supporting gateway-specific identifiers such as Twilio Account SID and Auth Token
- Granular per-module, per-event notification toggle matrix covering 22+ modules (General, Account, Appointment, CMMS, Contract, Fleet, HRM, CRM, POS, Recruitment, Retainer, Rotas, Sales, Support Ticket, Project, Training, vCard, Zoom Meeting, Double Entry, Commission, Hotel & Room, Workflow)
- Deep HR & workforce alert coverage including New Monthly Payslip, Leave Approve/Reject, Rota Leave Approve/Reject, New Rota, Rotas Time Change, New Availabilities, Interview Schedule, and Convert To Employee
- Real-time mobile delivery triggered directly by core module actions without manual composition

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Double Entry` · `Invoice` · `Retainer` · `Contract` · `Workflow` · `Twilio` · `Zoom` · `LMS` · `Support Ticket` · `Appointment` · `Assets` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup starts inside Settings > System Settings > SMS, where the administrator flips the SMS Integration toggle on, selects an SMS provider from the gateway dropdown (such as Twilio or AWS SNS), and enters the required API credentials (e.g., Twilio SID/Token). Next, the admin navigates through the Notification Settings tabs to toggle individual module events on or off across HRM, Rotas, Recruitment, Accounting, Sales, CRM, Projects, and Support Tickets. During daily operations, whenever an enabled event executes—such as payroll generating a monthly payslip or a manager approving a rota leave request—the platform resolves the recipient's stored phone number, formats the event message, and submits an API call to the active SMS gateway for mobile delivery.

```mermaid
flowchart TD
  A["Admin Opens System Settings / SMS"] --> B["Enable SMS Toggle and Select Gateway Provider"]
  B --> C["Save Provider API Credentials"]
  C --> D["Configure Per-Module Event Notification Toggles"]
  D --> E["Enabled Business Event Triggers e.g. Payslip or Leave"]
  E --> F["Resolve Recipient Mobile Number and Render Alert"]
  F --> G["Dispatch SMS via Selected Gateway API"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gateway Provider Selection | Admin enables SMS Integration toggle and chooses a gateway (e.g., Twilio or AWS SNS) from the provider dropdown | Dynamically reveals credential input fields tailored to the chosen SMS provider and validates non-empty tokens on save | Stores encrypted/configured gateway credentials and activates the workspace SMS transport layer |
| Notification Matrix Toggle | Admin enables or disables checkboxes/switches for specific events under module tabs (e.g., HRM > Leave Approve/Reject, Rotas > Rotas Time Change) | Persists boolean event flags in workspace notification settings | Immediately updates which domain events will trigger outbound SMS dispatches |
| HRM & Rota Event Firing | HR issues a monthly payslip, approves/rejects leave, or publishes a shift rota update | Checks whether the event flag is active, fetches the target employee's phone number, and invokes the configured provider SDK/API | Delivers an automated SMS alert directly to the employee's mobile phone |
| Commercial & Support Event Firing | User creates an invoice, converts a CRM lead to deal, logs a Double Entry journal, or posts a Support Ticket reply | Evaluates active notification flag and constructs message body with contextual entity identifiers | Sends immediate SMS confirmation to the customer, sales rep, or ticket requestor |
| Missing Credential or Invalid Phone Handling | An enabled event fires when gateway credentials are invalid or recipient lacks a phone number | Gateway API rejects the request or skips dispatch if phone attribute is null | Primary module action completes without blocking, though failed SMS delivery lacks an admin-facing retry log |


---

## 5. Changelog & Version History

- **Published:** 19 March 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.8` | April 3rd 2024 | Added | Add-on : SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Consolidate 9 Standalone Provider SMS Add-Ons into a Unified Pluggable Messaging Hub**
   WorkDo sells separate $39 add-ons for Vonage, Plivo, MSG91, Fast2SMS, Telesign, Zita SMS, Africa's Talking, and this SMS hub. In Master HRMS, engineer a single Provider Adapter architecture with automatic regional routing (e.g., MSG91 for +91, Africa's Talking for +254, Twilio/AWS SNS global fallback) and failover failover queues.

2. **[Workflow & Automation] Add Delivery Receipt Webhooks, Quota Throttling, and Quiet-Hours Scheduling**
   Capture provider DLR callbacks (queued, delivered, undelivered, carrier-blocked), enforce workspace monthly SMS spend caps, and defer non-urgent HR alerts (like shift announcements) outside employee quiet hours.

3. **[Security & Compliance] Implement E.164 Phone Normalization, Opt-Out (STOP) Handling, and DLT/10DLC Registration**
   Validate and store employee/client phone numbers in strict E.164 format, respect SMS opt-out preferences for TCPA/GDPR compliance, and support DLT template IDs/entity IDs required by Indian and US carriers.

4. **[UX & UI] Add Message Template Editor with Merge Variables and Live Segment Counter**
   Allow HR admins to customize SMS copy per event using safe placeholders ({{employee_name}}, {{leave_dates}}) with real-time GSM-7/UCS-2 character and multi-part segment cost estimation, plus a Test SMS button.

5. **[Master HRMS Integration] Bind SMS Preferences to Employee Self-Service Notification Profiles**
   Let employees choose per-category notification channels (Push, Email, SMS, WhatsApp) in their Master HRMS profile while allowing HR to mark compliance-critical alerts (emergency broadcasts, shift cancellations, OTP login) as mandatory SMS.
