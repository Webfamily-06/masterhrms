# Whatsender — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Whatsender |
| **Full Marketplace Title** | Whatsender – Dash SaaS Add-On |
| **SEO Positioning Headline** | Whatsender WhatsApp Notification Integration for Teams |
| **Slug / Product ID** | `whatsender-dash-saas-add-on` (WP ID: `20839`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #253 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 March 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/whatsender-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/whatsender-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Whatsender |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 343 Words |

---

## 2. Core Add-On Function

The Whatsender Add-On connects WorkDo Dash SaaS to the Whatsender third-party WhatsApp gateway API so organizations can trigger automated WhatsApp alerts without navigating Meta's formal Business Verification or Twilio's telecom setup. Configured solely through a single Whatsender API Key inside System Settings, it pushes real-time notifications across HRM, Account, CRM/Lead, Taskly, Sales, Invoices, Contracts, Zoom, and Appointments directly to recipients' phones—provided user phone numbers are captured during user creation. Released in v6.1 (8 sales), it serves cost-conscious SMBs seeking a fast, low-friction alternative WhatsApp relay.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Whatsender Account Holder**
- **HR, Project & Sales Managers**
- **Internal Staff & External Contacts (with Phone Numbers Configured)**

### Key Functional Capabilities
- Rapid single-field integration configured by entering a Whatsender API Key under Settings -> System Settings -> Whatsender
- Automated WhatsApp event dispatching connected to core ERP/workforce modules including HRM, Account, CRM/Lead, Taskly, Sales, Invoice, Contract, Zoom, and Appointment
- Mandatory user-level phone number prerequisite captured at user creation time to enable recipient routing
- Customizable event notification selection allowing admins to decide which task updates, reminders, and system alerts trigger WhatsApp messages
- Third-party Whatsender relay abstraction removing direct Meta Graph API token/app-review overhead for small deployments

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `Taskly` · `Sales` · `Invoice` · `Contract` · `WhatsApp` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins by registering an account on the external Whatsender platform, linking a WhatsApp device/number there, and generating an API Key. Inside WorkDo Dash SaaS, administrators must ensure user phone numbers are populated during user creation (an explicit documented prerequisite), then open Settings -> System Settings -> Whatsender, enter the Whatsender API Key, and toggle on the desired notification triggers across connected modules such as Account, Lead, HRM, Taskly, and Appointment. Whenever an enabled event occurs—like a new Taskly task assignment, appointment reminder, invoice update, or HRM alert—Dash SaaS invokes Whatsender's REST API using the stored API Key to deliver the WhatsApp message to the target user's mobile phone.

```mermaid
flowchart TD
  A["Generate Whatsender API Key and Save User Phones"] --> B["Enter API Key in System Settings Whatsender"]
  B --> C["Enable Desired Module Notification Toggles"]
  C --> D["ERP or Taskly Event Triggers in Dash SaaS"]
  D --> E{"Recipient Phone Present"}
  E -->|"No"| F["Skip WhatsApp Dispatch"]
  E -->|"Yes"| G["POST Message Payload to Whatsender API"]
  G --> H["WhatsApp Alert Reaches Recipient Phone"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Whatsender API Key Binding | Admin enters the Whatsender API Key under Settings -> System Settings -> Whatsender and saves | Stores the third-party gateway API key in tenant configuration and enables Whatsender outbound listeners | Confirms saved configuration and activates per-module notification toggles |
| User Creation Phone Prerequisite | Admin creates a new user with a mobile phone number populated in the user profile | Persists the phone number attribute that Whatsender listeners query as the destination WhatsApp target | User becomes eligible to receive automated Whatsender alerts across enabled modules |
| Taskly & Operational Event Trigger | Manager assigns a Taskly task, schedules a Zoom/Appointment, or issues a Contract/Invoice update | Event observer validates the Whatsender toggle, retrieves recipient phone number, and sends an authenticated POST to Whatsender's send endpoint | Recipient receives an instant WhatsApp alert even when logged out of Dash SaaS |
| Missing Phone Number or Disconnected Device Session | Enabled event fires for a user lacking a phone number, or the linked WhatsApp device session inside Whatsender has disconnected | Dispatcher either short-circuits on empty phone or receives a 4xx/5xx gateway error from Whatsender without interrupting the Dash database write | ERP action succeeds normally while the WhatsApp message fails silently until phone metadata or Whatsender device link is restored |


---

## 5. Changelog & Version History

- **Published:** 04 March 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.1` | March 21st 2025 | Added | Add-on : Whatsender Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Official Meta Policy Risk Warning, Rate-Limit Throttling & Anti-Ban Jitter**
   Unofficial/device-linked WhatsApp relays carry WhatsApp number-ban risk during burst traffic (e.g., batch payroll runs); add configurable per-minute pacing limits, randomized dispatch jitter, and an explicit compliance advisory recommending official Meta Cloud API for regulated HR/PII workloads.

2. **[Architecture & API] Live Device Session Health Check & Failover Adapter**
   Poll Whatsender's device/session status endpoint periodically so admins see a red Disconnected banner in Dash SaaS when the linked phone drops offline, and allow automatic failover to Email or SMS until reconnected.

3. **[UX & UI] Bulk User Phone Audit & Inline Country-Code Input**
   Because missing phone numbers silently break delivery for users created without one, provide a Missing Phone Numbers audit badge on the Whatsender settings page listing unreachable employees/users plus an international dial-code selector on the user creation form.

4. **[Workflow & Automation] Customizable Per-Event Message Templates & Test Send**
   Add editable multilingual message templates with dynamic merge tokens (recipient_name, task_title, due_date) and a Test Message button in Whatsender Settings to confirm API key validity immediately upon setup.

5. **[Master HRMS Integration] Consolidate Under Master HRMS Pluggable WhatsApp Transport Strategy**
   Rather than maintaining Whatsender as a separate siloed integration with narrower module hooks than WhatsApp (Twilio), expose Whatsender purely as an optional low-cost SMB transport plugin inside Master HRMS's centralized Notification Gateway so all HR workflows (leave, attendance, onboarding, payslips) work uniformly across any WhatsApp provider.
