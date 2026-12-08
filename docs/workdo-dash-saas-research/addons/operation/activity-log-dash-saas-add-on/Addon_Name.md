# Activity Log — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Activity Log |
| **Full Marketplace Title** | Activity Log – Dash SaaS Add-On |
| **SEO Positioning Headline** | User Activity Log Software for System Audit Tracking |
| **Slug / Product ID** | `activity-log-dash-saas-add-on` (WP ID: `3604`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #20 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 172 sales · 4.7/5 (11 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 August 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/activity-log-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/activity-log-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ActivityLog |
| **Captured Media Assets** | 5 Product Images · 1 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 277 Words |

---

## 2. Core Add-On Function

Serves as the cross-module operational audit trail and user action ledger for WorkDo Dash SaaS, automatically recording create, edit, and operational events performed across 20+ installed add-ons. It links every tracked action to a specific staff member, module, sub-module, URL, description, and timestamp/duration so administrators can monitor workforce usage, troubleshoot unexpected record mutations, and maintain baseline operational accountability.

### Primary Roles & Actors
- **Company Administrator**
- **Compliance / Audit Reviewer**
- **IT Operations Manager**
- **Department Supervisor**

### Key Functional Capabilities
- Passive cross-module event capture spanning 20+ add-ons including User Management, Appointment, Cleaning Management, CMMS, Contract, Documents, Feedback, File Sharing, Fix Equipment, Freight, Garage, Hospital, Innovation Center, Insurance, Internal Knowledge, Machine Repair, Notes, Repair Management, Sales, and Visitor Management
- Structured audit record storage capturing module, sub-module, descriptive summary, URL context, staff attribution, timestamp, and activity duration
- Dual-criteria filtering and search by Staff member dropdown and Add-On module dropdown for targeted investigations
- Administrative log entry deletion controls to prune unwanted or obsolete log rows

### Cross-Module Ecosystem Touchpoints
`Sales` · `Contract` · `Appointment`

---

## 3. High-Level Add-On Flow

After installing and activating the Activity Log add-on, no manual per-module hook configuration is documented; the add-on automatically listens to supported add-on lifecycle events across the platform. During daily operations, whenever a staff user performs a tracked operation (such as creating a user in User Management, updating a Contract, or modifying a Sales or Appointment record), the listener appends an activity entry containing the module, sub-module, action description, URL, staff user, and duration/timestamp. Administrators open the Activity Log sidebar page to inspect the unified ledger, narrow down entries using the side-by-side Staff and Add-On filter dropdowns, review troubleshooting/audit trails, or delete individual entries as needed.

```mermaid
flowchart TD
  A["Install & Activate Activity Log Add-On"] --> B["Staff Performs CRUD Action in Any Supported Add-On"]
  B --> C["System Listener Captures Module, Sub-Module, Staff & Timestamp"]
  C --> D["Persist Entry to Centralized Activity Log Table"]
  D --> E["Admin Opens Activity Log Sidebar View"]
  E --> F["Filter by Staff Member & Target Add-On Module"]
  F --> G["Inspect Action Trail for Audit or Delete Obsolete Rows"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Cross-Module Action Interception | Any authenticated staff user creates or edits a supported entity (e.g., creating a user in User Management or updating a Contract) | Event hook resolves active user ID, originating module and sub-module identifiers, action description, request URL, and timestamp | Appends a new structured audit row into the Activity Log table without blocking the primary user transaction |
| Staff & Module Filtering | Admin selects a specific Staff user and/or Add-On from the paired filter dropdowns on the Activity Log page | Queries the log table with composite indexed predicates on user_id and module_name | Re-renders the activity table showing only matching chronological actions performed by that staff member within the chosen add-on |
| Audit Trail Inspection | Admin loads the Activity Log sidebar view to investigate an incident or daily work diary | Fetches paginated activity records joined with staff metadata and formatted duration/timestamp values | Displays searchable list rows showing module, sub-module, action description, staff attribution, and activity duration |
| Log Entry Deletion | Admin clicks the Delete icon on an activity log row | Deletes the selected audit record from the activity_logs database table | Removes the entry from the table view and updates the rendered record list |


---

## 5. Changelog & Version History

- **Published:** 24 August 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Activity Log Add-on : Activity Log Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Activity Log Add-on : Activity Log Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Activity Log Updated |
| `v2.3` | August 25th 2023 | Added | Add-on : ActivityLog Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Make Audit Logs Append-Only (Remove Arbitrary Row Deletion) with Retention Policies**
   Allowing administrators to manually delete individual activity log rows breaks SOC 2, ISO 27001, and forensic audit integrity. Replace row-level delete with an immutable append-only log store, cryptographic hash chaining or WORM archive export, and policy-driven retention windows (e.g., 1–7 years).

2. **[Architecture & API] Capture Field-Level Before/After JSON Diffs, IP Address, and User-Agent Metadata**
   Recording only a prose description and URL is insufficient for forensic recovery when sensitive records change. Extend the logging middleware to store structured old_values/new_values JSON diffs (with PII/secret redaction), correlation IDs, client IP addresses, and actor impersonation context.

3. **[UX & UI] Add Date-Range Pickers, Action-Type Facets, and CSV/JSON SIEM Export**
   The current UI only documents Staff and Add-On dropdown filters. Add date/time range filters, CRUD event-type filters (Created, Updated, Deleted, Login, Exported), full-text keyword search, and scheduled export or webhook streaming to external SIEM tools.

4. **[Master HRMS Integration] Instrument High-Risk HR Events (Payroll Runs, Salary Changes, Leave Overrides, PII Views)**
   Notice that HRM is conspicuously absent from the documented 20-addon coverage list (which focuses on CMMS, Repair, Sales, and Notes). In Master HRMS, wire domain event auditing across employee compensation edits, payroll approvals, attendance overrides, document downloads, and RBAC permission changes.
