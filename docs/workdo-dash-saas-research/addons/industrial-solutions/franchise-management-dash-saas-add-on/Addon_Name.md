# Franchise Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Franchise Management |
| **Full Marketplace Title** | Franchise Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Franchise Management Software for Outlet Network Control |
| **Slug / Product ID** | `franchise-management-dash-saas-add-on` (WP ID: `27962`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #203 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 15 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 September 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/franchise-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/franchise-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FranchiseManagement |
| **Captured Media Assets** | 8 Product Images · 9 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 2364 Words |

---

## 2. Core Add-On Function

The Franchise Management Add-On provides franchisors and multi-brand retail/service networks with centralized governance across brands, franchise owners, physical branches, legal franchise agreements, operational audits, and automated royalty accounting. It links KYC-verified owner profiles and branch codes directly to contractual royalty percentages and periodic profit statements that automatically compute net profit and royalty amounts due. Executive dashboards aggregate branch health, monthly profit-versus-royalty trends, and audit follow-ups across the entire distributed network.

### Primary Roles & Actors
- **Franchisor Network Director**
- **Franchise Development & Legal Officer**
- **Field Franchise Compliance Auditor**
- **Franchise Royalty Accountant**
- **Franchisee / Branch Owner**

### Key Functional Capabilities
- Executive Franchise Dashboard featuring 6 KPI cards (Total Branches, Total Brands, Total Owners, Active Branches, Total Audits, Monthly Revenue), a Monthly Profit & Royalty Trend chart, and a Branch Status donut chart
- Multi-Brand, Owner KYC & Branch Network Hierarchy linking registered Brands (logo, industry, HQ) and ID-Proof-verified Franchise Owners to unique-coded Branches (Active/Inactive)
- Franchise Entity Governance tracking unique Franchise Codes, start/end periods, royalty percentages, KYC documents, bank details, benefits, and 4-state lifecycle standing (Active, Inactive, Suspended, Terminated)
- Scheduled Franchise Audits & Actionable Audit Notes recording branch audit scores across Scheduled/In Progress/Cancelled/Completed states alongside follow-up dates and Action Required flags
- Contractual Agreement Management capturing Initial Franchise Fees, Royalty Types, Royalty Percentages, Payment Frequencies (Monthly/Quarterly/Yearly), Bank Accounts, terms, and uploaded signed contract PDFs
- Automated Profit & Royalty Settlement Engine auto-calculating Net Profit (Total Sales minus Total Expenses) and auto-populating contracted Royalty Percentage and Royalty Amount with bank account and payment proof uploads

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Contract`

---

## 3. High-Level Add-On Flow

Setup establishes the organizational hierarchy across four linked registers: define corporate identities in Manage Brands, onboard franchisee principals with mandatory ID Proof in Manage Owners, register physical locations with unique Branch Codes in Manage Branches, and formalize operating entities with KYC documents, bank details, and royalty rates in Manage Franchises. Legal terms are codified in Manage Agreements (Start/End dates, Initial Franchise Fee, Royalty Type, Payment Frequency, signed agreement upload). Ongoing governance operates on two parallel tracks: compliance teams execute scored site checks in Manage Audits and log time-bound remediation follow-ups in Audit Notes (`Action Required` toggle + Follow Up Date), while finance teams record periodic Total Sales and Total Expenses in Manage Profits—where Net Profit and contracted Royalty Amounts auto-calculate and payment proof attachments reconcile royalty inflows into the Franchise Dashboard's Monthly Profit & Royalty Trend chart.

```mermaid
flowchart TD
  A["Register Brands & KYC-Verified Franchise Owners"] --> B["Create Coded Branches & Franchise Entities"]
  B --> C["Execute Franchise Agreement (Initial Fee & Royalty %)"]
  C --> D["Schedule Branch Audits & Log Scored Results"]
  D --> E["Track Action-Required Audit Follow-Up Notes"]
  C --> F["Record Periodic Branch Total Sales & Expenses"]
  F --> G["Auto-Calculate Net Profit & Royalty Amount Due"]
  G --> H["Upload Payment Proof & Update Revenue/Royalty Trends"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Owner & Franchise KYC Onboarding | Franchise Officer creates an Owner with mandatory ID Proof and registers a Franchise with unique Franchise Code, KYC Documents, and standing status | Validates required identity proof upload, unique code constraints, and brand/owner relational links | Publishes Active/Inactive/Suspended/Terminated standing across Manage Owners, Manage Branches, and Manage Franchises while refreshing Dashboard counts |
| Automated Net Profit & Royalty Calculation | Accountant selects a Franchise/Branch in Manage Profits and enters Total Sales and Total Expenses | Computes Net Profit (Total Sales - Total Expenses), auto-fetches the franchise's configured Royalty Percentage, and calculates exact Royalty Amount due | Displays computed Net Profit, Royalty %, and Royalty Amount inline, logs Payment Proof/Method against the Bank Account, and updates the Monthly Profit & Royalty Trend chart |
| Agreement Lifecycle & Fee Configuration | Legal Officer saves a Franchise Agreement with Initial Fee, Royalty Type, Payment Frequency (Monthly/Quarterly/Yearly), and signed contract attachment | Binds contractual period, payment frequency, and royalty terms to the selected Franchise and Branch | Lists agreement with Payment Status and Active/Inactive status badges for contract tracking and renewal review |
| Branch Audit Scoring & Follow-Up Flagging | Auditor updates Audit Status (Scheduled, In Progress, Cancelled, Completed) with a Score and creates an Audit Note toggling Action Required with a Follow Up Date | Links audit score to Franchise Branch and indexes flagged notes requiring follow-up verification | Displays truncated note previews with Action Required badges in Audit Notes and updates Total Audits KPI on the Dashboard |
| Network Filtering & Multi-Entity Drilldown | Director applies Active/Inactive filters or clicks View across Brands, Owners, Branches, or Audits | Executes filtered query and loads comprehensive entity detail view including uploaded KYC/Agreement/Payment files | Renders scoped branch health summaries and interactive Branch Status donut analytics |


### Documented State Transitions
- Status from the dropdown to set the franchise’s current standing, options (Active, Inactive, Suspended, Terminat

---

## 5. Changelog & Version History

- **Published:** 26 September 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Franchise Management Center Updated |
| `v6.8` | October 9th 2025 | Added | Add-on : Franchise Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Royalty Invoice Generation & Agreement Expiry Alerts**
   Manage Agreements defines Payment Frequency (Monthly/Quarterly/Yearly) and Manage Profits calculates Royalty Amounts, yet royalties must be manually logged and payment proof manually uploaded. Automatically spawn recurring Dash SaaS Accounting Invoices for Initial Fees and computed Royalties with online payment links and 90/60/30-day Agreement End Date renewal reminders.

2. **[Architecture & API] POS/Accounting Auto-Sync for Sales & Tiered Gross-vs-Net Royalty Formulas**
   Many real-world franchises calculate royalties as a percentage of Gross Sales (plus separate Marketing Fund %) or tiered revenue slabs rather than exclusively Net Profit, and rely on self-reported sales. Add configurable Gross Sales / Net Profit / Flat Minimum / Tiered royalty formulas and an ingestion API pulling daily POS sales from franchised branches.

3. **[UX & UI] Dedicated Franchisee Portal & Standardized Brand Audit Checklists**
   Provide franchise owners a scoped self-service portal to submit monthly sales figures, download brand playbooks/marketing kits, pay royalty invoices, and upload remediation evidence for Action Required Audit Notes—while upgrading free-form Audit Scores to structured multi-item brand-compliance checklists.

4. **[Security & Compliance] Immutable Agreement Revisions & KYC Document Encryption**
   Manage Owners, Franchises, and Agreements store sensitive ID Proofs, bank details, and signed legal contracts while still allowing direct Edit/Delete. Replace destructive delete with archive/amendment versioning and encrypt KYC/bank files with role-audited download tracking.

5. **[Master HRMS Integration] Multi-Branch Staff Segregation, Franchise Manager Onboarding & Training Compliance**
   Map Franchise Branches directly to Master HRMS Branch/Location structures so franchisors can optionally provide turnkey HR/shift management per franchisee branch while tracking mandatory Brand Operations Certification for each branch manager.
