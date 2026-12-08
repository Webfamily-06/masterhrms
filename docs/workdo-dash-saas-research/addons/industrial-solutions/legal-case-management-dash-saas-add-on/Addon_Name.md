# Legal Case Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Legal Case Management |
| **Full Marketplace Title** | Legal Case Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Legal Case Management Software for Court Matter Tracking |
| **Slug / Product ID** | `legal-case-management-dash-saas-add-on` (WP ID: `9134`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #132 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 33 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 January 2024 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/legal-case-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/legal-case-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LegalCaseManagement |
| **Captured Media Assets** | 10 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 2083 Words |

---

## 2. Core Add-On Function

The Legal Case Management add-on gives law firms, corporate counsel, and solo advocates a structured litigation and matter-management workspace covering court hierarchies, user-linked advocate credentials, client case initiators, confidential case files, hearing dockets, versioned legal documents, reminder notes, and case-level financial ledgers. Creating a Case Hearing automatically propagates the updated Next Hearing Date back to the master Case Overview, eliminating missed court dates. Unified tracking of Legal Fees, Court Fees, Case Expenses, and Fee Receipts keeps litigation accounting transparent and audit-ready.

### Primary Roles & Actors
- **Managing Partner / Lead Advocate**
- **Paralegal / Legal Clerk**
- **Client / Case Initiator**
- **Legal Billing & Accounts Officer**

### Key Functional Capabilities
- Legal Dashboard presenting KPI cards (Total Cases, Active Cases, Registered Advocates, Case Initiators, Upcoming Hearings), Monthly Progress chart (Created vs. Closed), and Case Status Overview (Active/Pending/Closed)
- Jurisdictional Court Hierarchy registry (Court Type, Address, Jurisdiction, Status filters), Bar-linked Advocate profiles (Bar Council Number, License Number, Practice Areas, Experience), and Case Initiators (Tax ID, Company, Emergency Contacts)
- Case Registry with Case Type, Priority, Status, `Is Confidential` access toggle, Filing Date, Next Hearing Date, Opposing Party, Case Value, and Estimated Cost
- 5-section Manage Case Details hub: Overview (Case/Court/Advocate panels), Case Hearings (Judge, Court Room, Purpose, Attendance Status, auto-updating Next Hearing Date), versioned Case Documents, reminder-tagged Case Notes, and Case Financial summary
- Dedicated Litigation Accounting via Manage Case Expense (Expense Type, Payment Method, approval/clearance status) and Manage Fee Receive (linked to Case, Case Initiator, Fee Type, Bank Account)

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Retainer`

---

## 3. High-Level Add-On Flow

Law firms start by registering Courts (jurisdiction, type, contact details), onboarding Advocates linked to Users (recording Bar Council and License Numbers, specializations, and experience), and setting up Case Initiators (clients/companies with Tax IDs). Legal teams open Cases with priority, status, opposing party, optional `Is Confidential` protection, assigned advocate, court, and filing details. Drilling into Manage Case Details centralizes litigation execution across five panels: scheduling Case Hearings (automatically syncing the Next Hearing Date onto Case Overview), uploading versioned Case Documents, recording reminder-dated Case Notes with tags, and monitoring the Financial roll-up. Throughout the matter lifecycle, accounting staff log reimbursable Case Expenses and client Fee Receipts linked to bank accounts while partners track monthly caseload closure trends on the Dashboard.

```mermaid
flowchart TD
  A["Setup Courts Hierarchy, Bar-Linked Advocates & Case Initiators"] --> B["Open Legal Case (Court, Advocate, Priority & Confidentiality Flag)"]
  B --> C["Schedule Case Hearings (Auto-Sync Next Hearing Date)"]
  B --> D["Upload Versioned Case Documents & Reminder Case Notes"]
  B --> E["Log Reimbursable Case Expenses (Court/Travel/Filing Fees)"]
  B --> F["Record Client Fee Receipts Linked to Case & Bank Account"]
  C --> G["Monitor Litigation Dashboard (Upcoming Hearings & Monthly Closures)"]
  F --> G
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Hearing Creation & Next Hearing Auto-Sync | Advocate or paralegal clicks Create in Case Hearings inside Case Details and saves Hearing Date, Time, Court Room, Judge Name, and Attendance Status | Persists the hearing docket entry and automatically overwrites the parent Case's Next Hearing Date attribute | Displays the updated Next Hearing Date immediately in Case Overview and increments Upcoming Hearings on the Legal Dashboard |
| Confidential Case Creation | Lead counsel creates a Case with the Is Confidential toggle enabled | Stores confidentiality flag alongside Case Number, Court, Advocate, Case Initiator, and Priority metadata | Adds the case to Manage Case and Case Status Overview while marking sensitive matter status |
| Document Versioning & Reminder Notes | Paralegal uploads a Case Document with Version metadata or logs a Case Note with Reminder Date and Tags | Records uploader identity, timestamp, document type, and version string or indexes tagged reminder note under the matter | Renders versioned evidence rows in Case Documents and searchable dated memos in Case Notes |
| Matter Financial Consolidation | Accounts clerk adds a Case Expense or records a client Fee Receive bound to the Case and Case Initiator | Links Expense Type / Fee Type, Payment Method, and bank account details to the case ID and recalculates Legal Fees, Court Fees, and Other Expenses totals | Updates the Financial tab inside Manage Case Details with consolidated fee receipts versus incurred case costs |


### Documented State Transitions
- Status from the dropdown, Is Confidential toggle no/off manage, select the Filing Date and Next Hearing Date, Es
- status from the dropdown, Enter the Purpose, Court Room, Judge Name, select the Attendance Status from the dropd

---

## 5. Changelog & Version History

- **Published:** 29 January 2024 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in Legal Case Management Add-on : Legal Case Management Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Legal Case Management Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Legal Case Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Ethical-Wall RBAC on Is Confidential Matters & Conflict-of-Interest Screening**
   Enforce strict server-side access lists when `Is Confidential` is ON (restricting visibility exclusively to the assigned Advocate and designated paralegals with read audit logs), and run automated Conflict-of-Interest checks against Opposing Parties before opening new cases.

2. **[Workflow & Automation] Billable Time-Tracking, Trust/IOLTA Retainer Ledger & Automated Court Deadline Rules**
   Integrate with the Retainer module for compliant client trust-account drawdowns, add 6-minute billable time entry converting directly into legal invoices, and trigger automated email/SMS hearing alerts 72h and 24h before Next Hearing Dates.

3. **[Architecture & API] Fix Manage Case Initiators UI Copy Bug & Add Statutory Limitation Calculators**
   Correct minor form/table label copy in Case Initiators (currently echoing 'fee received' text) and add jurisdiction-aware filing/statute-of-limitations countdown timers synced to court calendars.

4. **[Master HRMS Integration] Advocate Bar License Renewal Tracking, Utilization KPIs & Partner Fee-Share Payroll**
   Link Advocate profiles to Master HRMS employees to monitor annual Bar Council license/CLE renewals, track billable caseload utilization per lawyer, and automate associate/partner origination fee splits into payroll.
