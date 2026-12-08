# Cleaning Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Cleaning Management |
| **Full Marketplace Title** | Cleaning Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Cleaning Business Management Software for Service Teams |
| **Slug / Product ID** | `cleaning-management-dash-saas-add-on` (WP ID: `9424`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #121 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 38 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 February 2024 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/cleaning-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/cleaning-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CleaningManagement |
| **Captured Media Assets** | 8 Product Images · 14 Documentation Screenshots |
| **Documentation Depth** | 15 Sections · 1004 Words |

---

## 2. Core Add-On Function

The Cleaning Management add-on coordinates residential and commercial cleaning companies from external or walk-in booking intake through team dispatch, post-cleaning quality inspections, automated invoicing, complaint resolution, equipment maintenance, and operational expense tracking. A dedicated Active toggle on Manage Services controls which offerings appear on the shareable public booking portal in real time. Enforcing an inspection checkpoint ('cleaning' vs. 'dirt' outcome) between job execution and invoicing ensures service quality before billing.

### Primary Roles & Actors
- **Cleaning Operations Manager**
- **Cleaning Crew Member / Team Lead**
- **Quality Inspector**
- **Residential / Commercial Client**

### Key Functional Capabilities
- Cleaning Dashboard featuring shareable external Booking Link, Total Revenue KPI, interactive Booking Calendar, 6-Month Revenue Trend bar chart, Booking Status pie chart (Accepted/Rejected/Pending), and Last 7 Days Bookings
- Cleaning Team Management grouping base users into Active/Inactive service crews and Manage Services toggling frontend visibility per SKU/service item
- Walk-In and Client Booking Requests capturing Building Type, Building Unit, service Items, address, and inline lifecycle actions (Approve/Reject, Start/End Cleaning, Convert to Inspection)
- Quality Inspection queue tracking Assigned Team, Team Members, Start/End timestamps, Inspection Status, and cleaning/dirt pass-fail actions feeding automated Manage Invoices (Paid/Unpaid)
- Operational controls for Equipment Maintenance, Client Complaints (linked to Booking Request ID and System Setup Complaint Types), and Expense Tracking (categorized via System Setup Expense Types)

### Cross-Module Ecosystem Touchpoints
`Invoice` · `System Setup`

---

## 3. High-Level Add-On Flow

Service managers configure Complaint Types and Expense Types in System Setup, assemble Active Cleaning Teams from base staff users, and flip the frontend Active toggle on published services under Manage Services. Bookings arrive via the shareable external Booking Link or direct entry (Client or Walk-in) with Building Type, Building Unit, service items, and cleaning date. Managers Approve or Reject bookings, dispatch crews who trigger Start Cleaning and End Cleaning timestamps, and convert finished jobs to the Inspection queue where inspectors evaluate quality ('cleaning' vs. 'dirt'). Passed inspections automatically generate itemized Cleaning Invoices tracking time duration and Paid/Unpaid status, while supervisors log tool Maintenance, resolve booking-linked Client Complaints, and categorize labor/supply Expenses.

```mermaid
flowchart TD
  A["Setup Complaint/Expense Types, Teams & Active Frontend Services"] --> B["Receive Walk-In, Client, or Public Link Booking Request"]
  B --> C["Approve Request & Assign Cleaning Team"]
  C --> D["Track Start Cleaning to End Cleaning Duration"]
  D --> E["Convert to Quality Inspection (Clean vs. Dirt Check)"]
  E --> F["Auto-Generate Client Invoice & Track Payment Status"]
  F --> G["Handle Complaints, Equipment Maintenance & Crew Expenses"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Service Frontend Visibility Toggle | Admin flips the Active toggle switch ON or OFF on a service item in Manage Services | Updates publication eligibility flag for the SKU/service record | Immediately shows or hides that cleaning service on both the external shareable booking link and internal booking creation dropdown |
| Booking Execution & Inspection Conversion | Coordinator approves a Booking Request, clicks Start Cleaning / End Cleaning, and selects Convert to Inspection | Records job start/end timestamps, computes service duration, and pushes the booking with assigned team members into the Inspection table | Updates Dashboard Booking Status charts and queues the completed job for supervisor quality verification |
| Inspection Sign-Off & Invoice Generation | Quality Inspector marks an inspection clean/passed from the Inspection Action column | Finalizes inspection status and automatically spawns a linked Cleaning Invoice carrying Customer, Assigned Team, Duration, and Amount | Adds a new Unpaid invoice row in Manage Invoices and updates Total Revenue and 6-Month Revenue Trend analytics upon payment |
| Complaint & Expense Attribution | Supervisor logs a Client Complaint bound to a Booking Request ID or submits an operational Expense | Links System Setup Complaint Type or Expense Type metadata with resolution/transaction dates and status | Records traceable service-quality issues against the originating booking and populates cost-tracking ledgers |


### Documented State Transitions
- status from a dropdown (such as active or inactive), and choose team members from the member dropdown
- Status from the dropdown, and write a Description

---

## 5. Changelog & Version History

- **Published:** 09 February 2024 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Cleaning Management Add-on : Cleaning Management Updated |
| `v3.5` | February 16th 2024 | Added | Add-on : Cleaning Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Recurring Contract Cleaning Schedules & Automated Re-Clean Dispatch on Failed Inspection**
   Support recurring weekly/bi-weekly/monthly office cleaning contracts that auto-generate booking slots, and automatically schedule a zero-cost corrective re-clean work order whenever an Inspection fails ('dirt').

2. **[UX & UI] Mobile Crew Checklists, Room-by-Room Photo Proof & Route Map**
   Give field cleaning crews a mobile view showing daily job addresses on a map, room checklists by Building Type, and mandatory before/after photos attached to the Inspection record.

3. **[Architecture & API] Job-Level Margin Calculation Linking Invoices, Crew Hours & Consumable Expenses**
   Allow Expenses (detergents, supplies, travel) to link directly to a Booking Request ID so managers can view true per-job net profitability alongside total revenue trends.

4. **[Master HRMS Integration] Crew GPS Clock-In/Out, Shift Availability & Quality-Bonus Payroll Sync**
   Connect Cleaning Team members to Master HRMS employee rosters so Start/End Cleaning timestamps validate field attendance, prevent assigning employees on approved leave, and feed inspection-pass bonuses into payroll.
