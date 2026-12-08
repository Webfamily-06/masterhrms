# CMMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | CMMS |
| **Full Marketplace Title** | CMMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | CMMS Maintenance Management Software for Work Orders |
| **Slug / Product ID** | `cmms-dash-saas-add-on` (WP ID: `3678`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #51 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 106 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/cmms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/cmms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CMMS |
| **Captured Media Assets** | 11 Product Images · 13 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 1512 Words |

---

## 2. Core Add-On Function

The CMMS (Computerized Maintenance Management System) add-on orchestrates industrial facility maintenance, reactive work orders, preventive maintenance schedules (PMS), machinery components, spare parts procurement, and supplier tracking across multiple plant locations. It equips floor teams with location-bound QR codes and shareable intake links to accelerate fault reporting while giving maintenance supervisors visibility into workload trends, technician time logs, and repair costs. Native hooks into Slack, Telegram, Twilio, WhatsApp, and base Product & Service catalogs tie maintenance execution to enterprise communications and parts purchasing.

### Primary Roles & Actors
- **Maintenance Manager**
- **Facility Technician**
- **Equipment Operator / Requester**
- **Spare Parts Procurement Officer**

### Key Functional Capabilities
- Location-scoped CMMS Dashboard with 4 KPI cards (Total PMs, Completed Work Orders, etc.), Work Orders trend line chart, and location QR/shareable request links
- Personalized User Dashboard summarizing Total, Pending, and Completed maintenance requests with priority-coded Work Order History
- End-to-end Work Order Tracking supporting priorities (High, Medium, Low), component/part attachment, work instructions, technician assignment, Task Completed time logging, and invoice links
- Machinery Component registry with SKU, model, brand, operating metadata, thumbnail, and parts sourced from base Product & Service
- Preventive Maintenance Scheduling (PMS), Supplier Directory, and Maintenance POS/Purchase Order tracking with Slack/Telegram/Twilio/WhatsApp notifications

### Cross-Module Ecosystem Touchpoints
`POS` · `Sales` · `Invoice` · `Webhook` · `Workflow` · `Zapier` · `Twilio` · `Slack` · `Telegram` · `WhatsApp` · `Procurement` · `Assets`

---

## 3. High-Level Add-On Flow

Setup starts by registering plant Locations (each automatically receiving a scannable QR code and copyable Work Request link), creating Suppliers, and cataloging machinery Components linked to locations and spare Parts pulled from WorkDo's Product & Service inventory. Maintenance managers schedule recurring Preventive Maintenance (PMS) tasks with parts, invoices, and time logs, while floor staff submit reactive breakdowns via QR scans or the Work Orders module. Technicians execute assigned work orders, attach consumed parts and reports, click Task Completed to record actual labor duration, and trigger automated notifications over Email, Slack, Telegram, Twilio, or WhatsApp; parts replenishment flows through the Suppliers and POS/Purchase Order views.

```mermaid
flowchart TD
  A["Register Plant Locations & Generate QR Links"] --> B["Catalog Machinery Components, Parts & Suppliers"]
  B --> C["Schedule Preventive Maintenance (PMS) Tasks"]
  A --> D["Submit Reactive Request via QR or User Dashboard"]
  C --> E["Assign Work Order with Priority & Instructions"]
  D --> E
  E --> F["Consume Parts, Log Completion Time & Reports"]
  F --> G["Emit Alerts & Replenish Stock via Supplier POs"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Location QR Code & Request Intake | Operator scans a location's QR code or opens its copied Work Request Link and submits a fault form | Binds the request to the encoded plant Location ID, assigns initial Pending status, and dispatches notification webhooks (Email/Slack/Telegram/WhatsApp) | Creates a new request visible on the requester's User Dashboard and in the Maintenance Manager's location-filtered Work Orders queue |
| Dashboard Location Context Switch | Maintenance Manager selects a different site from the top location dropdown on the CMMS Dashboard | Re-queries Total PMs, Completed Work Orders, open counts, and daily time-series work order metrics scoped to that facility | Dynamically updates the four KPI cards, Work Orders line chart, and active location QR code widget |
| Work Order Completion & Time Logging | Assigned technician clicks the Task Completed button on a Work Order and submits consumed hours | Records labor duration against the work order, updates status to Completed, and associates logged Parts and diagnostic Reports | Marks the request completed with a green indicator on both admin and user dashboards and fires completion alerts to configured channels |
| PMS & Parts Purchase Tracking | Supervisor opens a Preventive Maintenance or POS record and adds spare parts linked to base Product & Service items and a Supplier | Links product SKU metadata, supplier terms, PO date, and expected delivery date into the maintenance cost and procurement ledger | Populates the Parts, Invoice, and POS tables so managers can track repair spend and incoming spare deliveries per location |


---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in CMMS Add-on : CMMS Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in CMMS Add-on : CMMS Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : CMMS Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : CMMS Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : CMMS Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : CMMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Meter-Based & Calendar-Recurrence Auto-Generation for PMS**
   Upgrade PMS from manually triggered records to a true recurrence scheduler supporting calendar intervals (weekly/monthly/quarterly) and equipment runtime meters (hours/cycles) that automatically spawn Work Orders ahead of due dates.

2. **[Architecture & API] Real-Time Spare Parts Inventory Reservation & Stock Deduction**
   Synchronize parts attached to Work Orders and received via Maintenance POs with real stock quantities so consuming a part atomically deducts warehouse stock and triggers low-stock reorder alerts.

3. **[UX & UI] Mobile-First Offline Technician Mode with Checklist & Photo Proof**
   Build an offline-capable mobile checklist view for technicians on plant floors with barcode component scanning, mandatory safety lockout/tagout checkboxes, and before/after photo uploads.

4. **[Master HRMS Integration] Technician Certification Matching & Overtime Labor Sync**
   Integrate Work Order technician assignments with Master HRMS skills/safety certifications (e.g., HVAC, high-voltage) and push logged Task Completed hours directly into HR timesheets and maintenance shift schedules.

5. **[Security & Compliance] SLA Escalation Rules & OSHA/ISO Maintenance Audit Trail**
   Add priority-based SLA timers with automatic escalation to plant supervisors and maintain immutable sign-off logs capturing MTBF, MTTR, and regulatory inspection compliance.
