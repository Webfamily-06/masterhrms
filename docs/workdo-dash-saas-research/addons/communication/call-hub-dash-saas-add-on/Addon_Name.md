# Call Hub — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Call Hub |
| **Full Marketplace Title** | Call Hub – Dash SaaS Add-On |
| **SEO Positioning Headline** | Call Management Software for Customer Call Logging |
| **Slug / Product ID** | `call-hub-dash-saas-add-on` (WP ID: `4278`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #73 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 70 sales · 4.9/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/call-hub-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/call-hub-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CallHub |
| **Captured Media Assets** | 7 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 1107 Words |

---

## 2. Core Add-On Function

Call Hub centralizes outbound and inbound call and SMS planning, execution logging, and communication analytics across WorkDo Dash SaaS modules including HRM, CRM, Accounting, Property Management, School-Institute, Agriculture, and Hospital Management. Teams build structured Call Lists assigned to staff members, log detailed call outcomes with automatic start/end timestamps, durations, priorities, and notes, and evaluate channel volume via interactive Call Reports. It closes the accountability gap between ERP records (employees, leads, clients, vendors, tenants, patients) and verbal/SMS touchpoints.

### Primary Roles & Actors
- **HR Operations & Recruitment Specialist**
- **Sales / CRM Representative**
- **Accounts Receivable & Support Agent**
- **Operations / Call Center Supervisor**

### Key Functional Capabilities
- Custom Call Type taxonomy management (Create, Search, Edit, Delete) to classify calls by business purpose across departments
- Cross-module Call List creation linking Accounting, CRM, HRM, School, Agriculture, Property, and Hospital entities with assigned user (plus inline 'Create user' shortcut), Call Type, Direction (Inbound/Outbound/Other), Subject, and Description
- Summary KPI dashboards on both Manage Call Lists (Total Calls, Inbound, Outbound, Call Types) and Call Report (Total Calls, Inbound, Outbound, Avg/Day)
- Expandable Call History drawer/table per call list tracking Contact, Assigned To, Log Type (Call/SMS), Start Time, Duration, Status, Priority, importance, and searchable notes/phone numbers
- Time-series Call Trends analytics comparing call and SMS activity across Last 7 days, Last 30 days, and Last 90 days with toggleable Line Chart and Bar Chart views

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `CRM` · `Twilio` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins under Call Hub > Manage Call Types, where admins define reusable communication categories (e.g., Interview Screening, Collection Follow-up, Support Callback) and configure cross-module event hooks (such as HRM New Monthly Payslip, Leave Approve/Reject, CRM New Lead/Deal, Accounting New Customer/Vendor). In core operations, staff open Manage Call Lists, click Create, bind a target Module/record, assign a User, pick Call Type and Direction (Inbound/Outbound/Other), and enter Subject/Description. As calls or SMS interactions occur, agents open Call History from the list's Actions column to log individual contact attempts with phone numbers, log type, start/end timestamps, duration, priority, status, and notes, expandable inline per call list. Finally, supervisors monitor team throughput in Call Report via KPI cards and 7/30/90-day Line or Bar trend charts.

```mermaid
flowchart TD
  A["Define Custom Call Types in Manage Call Types"] --> B["Create Call List: Select Module, Assignee, Type & Direction"]
  B --> C["Display Summary KPIs: Total, Inbound, Outbound & Types"]
  C --> D["Open Call History & Initiate Call or SMS Follow-Up"]
  D --> E["Log Contact, Start/End Time, Duration, Priority, Status & Notes"]
  E --> F["Search & Filter Expandable History by Phone, Note or Type"]
  E --> G["Aggregate Call vs SMS Metrics in Call Report"]
  G --> H["Analyze 7/30/90-Day Trends via Line or Bar Charts"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Call Type Taxonomy Creation | Admin enters a Name in Create Call Type modal and clicks Create | Validates uniqueness and inserts the custom category into Call Types master lookup | Adds the new Call Type to the table and populates it immediately inside Call List creation and Call History filter dropdowns |
| Call List Creation & Cross-Module Binding | User selects Module (e.g., HRM, CRM, Accounting), Assignee, Call Type, Direction (Inbound/Outbound/Other), and Subject, then submits | Associates the call plan with the target module entity and assigned staff user, and recalculates top summary card counters | Renders the new entry in Manage Call Lists table (Module, Subject, Assigned To, Call Type, Direction, Date, Actions) and increments Total/Inbound/Outbound KPI cards |
| Call History Expansion & Filtering | User clicks the expand arrow on a call list entry or filters by phone number/note and All Types dropdown | Queries child call/SMS execution records linked to the parent call list matching search and type predicates | Expands an inline sub-table displaying Contact, Assigned To, Log Type, Start Time, Duration, Status, Priority, and row Actions |
| Call Outcome & Timestamp Logging | Agent records a completed call or SMS interaction with priority, status, and follow-up notes | Calculates elapsed call duration from start/end timestamps, persists the interaction log, and updates report aggregates | Appends the timestamped record to Call History and refreshes overall activity metrics |
| Reporting Period & Chart Mode Switch | Supervisor clicks Last 7 days / Last 30 days / Last 90 days or switches between Line Chart and Bar Chart on Call Report | Re-aggregates call and SMS log counts by day bucket and computes Avg/Day KPI over the selected range | Updates the 4 KPI summary cards and re-renders the Call Trends visualization in the selected chart style |


---

## 5. Changelog & Version History

- **Published:** 06 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Call Hub Add-on : Call Hub Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Call Hub Add-on : Call Hub Updated |
| `v6.3` | May 14th 2025 | Updated | Add-on : Call Hub Updated |
| `v2.8` | October 6th 2023 | Added | Add-on : Call Hub Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Native WebRTC Click-to-Call & Automated Telephony CDR Sync**
   Integrate directly with Twilio Voice/Programmable SIP or Exotel webhooks so clicking a contact number places an in-browser WebRTC call and automatically captures real call duration, disposition, and call recording URLs instead of relying on manual agent logging.

2. **[Master HRMS Integration] Candidate Screening & Employee Wellness Check-In Integration**
   Bind Call Hub directly to Master HRMS Recruitment pipelines and Employee Helpdesk cases so recruiter phone screens automatically appear on the applicant's hiring timeline and trigger next-stage interview scheduling.

3. **[Security & Compliance] Call Recording Consent Disclosure, DNC Scrubbing & PII Masking**
   Add Do-Not-Call (DNC) opt-out flags per contact, regional call-recording consent checklists, and role-based phone number masking so non-authorized staff cannot export raw employee or customer phone directories.

4. **[Workflow & Automation] Follow-Up Callback Reminders & Outcome-Driven Task Triggers**
   Allow logging a call status such as 'No Answer' or 'Callback Requested' with a scheduled follow-up timestamp that automatically creates a To-Do reminder and calendar alert for the assigned agent.
