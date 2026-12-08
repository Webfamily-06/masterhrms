# Custom Alert — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Custom Alert |
| **Full Marketplace Title** | Custom Alert – Dash SaaS Add-On |
| **SEO Positioning Headline** | Custom Alert System for Conditional Business Notifications |
| **Slug / Product ID** | `custom-alert-dash-saas-add-on` (WP ID: `22434`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #130 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 34 sales · 5/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 14 May 2025 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/custom-alert-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/custom-alert-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CustomAlert |
| **Captured Media Assets** | 5 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 543 Words |

---

## 2. Core Add-On Function

Provides an in-app operational broadcast and targeted user alerting utility within WorkDo Dash SaaS, enabling administrators to deliver time-sensitive notices, maintenance warnings, or module-specific alerts directly inside users' workspaces. By distinguishing between immediate user-targeted broadcasts ('Now') and delayed, audience-filtered scheduled alerts ('Custom' with a configurable 'Number of Days' delay), it ensures urgent operational communications reach the exact intended recipients without cluttering unrelated teams.

### Primary Roles & Actors
- **Company Administrator**
- **Operations / IT Maintenance Coordinator**
- **Finance / Sales Manager**
- **Targeted Workspace Employee / User**

### Key Functional Capabilities
- Centralized Custom Alert list page displaying all previously created platform alerts with top-bar Create action
- Severity and tone classification through selectable Alert Types (e.g., informational, warning, urgent alert styles)
- Dual delivery timing modes: 'Now' for immediate broadcast to multi-selected users, or 'Custom' for delayed, filtered audience delivery
- Relative delay scheduling via the 'Number of Days' field that calculates future display start dates automatically
- Granular display frequency and audience/module targeting controls (covering general notices and add-on-specific contexts such as Sales and Invoices)

### Cross-Module Ecosystem Touchpoints
`Sales` · `Invoice`

---

## 3. High-Level Add-On Flow

After installing the Custom Alert add-on, administrators open the Custom Alert item from the main sidebar to review existing alerts. Clicking Create opens the alert authoring form where the admin selects the appropriate Alert Type (informational, warning, urgent), crafts the message content, configures display frequency and target scope (general workspace or specific add-on context), and chooses delivery timing. Selecting 'Now' lets the admin multi-select target users for immediate display upon next load/session; selecting 'Custom' reveals audience filter rules and the 'Number of Days' delay input so the system calculates when to begin surfacing the alert. Once saved, the runtime alert evaluator checks active alerts for each signed-in user and renders styled in-app banners or popups exclusively to matching audiences during the configured window.

```mermaid
flowchart TD
  A["Open Custom Alert Sidebar & Click Create"] --> B["Select Alert Type: Info, Warning or Urgent"]
  B --> C["Author Message & Configure Display Frequency"]
  C --> D{"Choose Delivery Timing Mode"}
  D -->|"Now"| E["Multi-Select Specific Users for Immediate Broadcast"]
  D -->|"Custom"| F["Set Audience Filters, Module Scope & Number of Days Delay"]
  E --> G["Persist Alert Rule & Activate Display Engine"]
  F --> G
  G --> H["Render Targeted In-App Alert to Matching Logged-In Users"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Alert Type & Styling Selection | Admin selects an Alert Type (informational, warning, urgent) in the Create Custom Alert form | Maps the chosen type to semantic severity metadata and UI color/icon theme classes | Configures the visual presentation tier so recipients can distinguish routine updates from urgent maintenance warnings |
| Immediate vs Custom Scheduling Branch | Admin switches timing mode between 'Now' and 'Custom' | Conditionally displays multi-user selector (Now) or audience filter selectors plus 'Number of Days' offset calculator (Custom) | Dynamically adapts form inputs and computes the scheduled activation date when a day delay is entered |
| Alert Rule Persistence | Admin submits the configured Custom Alert form | Validates alert type, message body, audience targeting, and computed start timestamp, then inserts the record | Appends the new alert to the Custom Alert management table and immediately arms the frontend alert evaluator |
| Targeted User Display Evaluation | A workspace user logs in or navigates to a targeted add-on page (e.g., Sales/Invoice) | Evaluates active alerts matching the user's ID/role, current date >= computed start date, module scope, and display frequency cap | Displays the styled alert banner or dialog to authorized recipients while hiding it from non-targeted users |


---

## 5. Changelog & Version History

- **Published:** 14 May 2025 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Custom Alert Add-on : Custom Alert Updated |
| `v6.3` | May 14th 2025 | Added | Add-on : Custom Alert Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add Exact Date-Time Windows, Timezone Awareness, and Condition-Driven Auto-Triggers**
   Relying solely on a 'Number of Days' delay lacks hour-level precision for planned downtime windows (e.g., 'Maintenance Sunday 02:00–04:00 UTC') and lacks automatic expiry timestamps. Add start/end datetime pickers with timezone conversion plus event-driven rules (e.g., auto-alert users whose profile is incomplete or whose invoice is overdue).

2. **[UX & UI] Differentiate Alert Placement (Top Banner, Toast, Blocking Modal) with Live Preview & Impression Metrics**
   Because the documentation shows no impression analytics or placement controls, admins cannot verify if critical alerts were actually seen or dismissed. Add selectable display surfaces (dismissible top ribbon, corner toast, modal), a live alert preview, and delivery/dismissal telemetry counters on the list table.

3. **[Architecture & API] Consolidate Overlapping Semantics with Notice Board and Reminder Engines**
   Custom Alert overlaps heavily with Notice Board's Critical Pop-Up Alerts and Reminder's scheduled notifications, creating fragmented admin UX. Architect a single unified Notification & In-App Messaging Service with pluggable delivery channels (in-app banner, modal, push, email, Slack) and shared audience segmentation.

4. **[Master HRMS Integration] Target Alerts by HR Org Attributes (Branch, Shift, Employment Type, Probation Status)**
   In Master HRMS, extend Custom Alert audience filters beyond individual user picks to dynamic HR cohorts—such as 'All Night-Shift Staff in Warehouse B', 'Employees Missing Tax Declarations', or 'Managers with Pending Leave Approvals'—with deep-link CTA buttons directly to the required HR action.
