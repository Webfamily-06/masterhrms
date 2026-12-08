# Library Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Library Management |
| **Full Marketplace Title** | Library Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Library Management System Software for Book Circulation |
| **Slug / Product ID** | `library-management-dash-saas-add-on` (WP ID: `22882`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #290 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 June 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/library-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/library-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LibraryManagement |
| **Captured Media Assets** | 7 Product Images · 9 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 1948 Words |

---

## 2. Core Add-On Function

Centralizes physical book circulation and library administration across ISBN-indexed book cataloging, member I-Cards with borrowing limits and expiry windows, book request approvals, issue/return tracking, and automated penalty fine billing. Updated with modern UI refinements through v8.2, it delivers six-month circulation trends and disciplined fine reconciliation from one dashboard.

### Primary Roles & Actors
- **Chief Librarian / Library Administrator**
- **Circulation Desk Assistant**
- **Library Member / I-Card Holder (Core User)**
- **Finance / Fine Collection Clerk**

### Key Functional Capabilities
- Library Management Dashboard surfacing headline KPI cards (Total I-Cards, Total Books, Book Requests, Book Issues, Authors, Publishers, Fines), a 6-month dual-line Book Issues & Requests Trend chart, and a tabbed Latest Records feed
- System Setup governing global Library Settings fine rules (Missing Amount, damaged/overdue penalty amounts) and Book Categories
- Normalized Bibliographic Catalog combining Manage Authors, Manage Publishers, and Manage Books (Book Name, ISBN, Author, Publisher, Category, Published Date, Price, Total Quantity, live Available stock, Status)
- Member Manage ICards binding Core Users to unique ICard IDs with Issue Date, Expiry Date, configurable Book Limit (max concurrent loans), Notes, and list/grid views
- Controlled Circulation Workflow spanning Manage Book Requests (Pending -> Approve/Reject with logged decline reasons) and Manage Book Issues (Issue Date, Due Date, and Return modal assessing condition to auto-calculate Total Fine Amount)
- Dedicated Manage Book Fines lifecycle tracking late, damaged, and missing book penalties with Pending -> Approve/Reject adjudication, pre-filled Create Payment recording, and documented dispute/waiver tracking

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Librarians configure global fine policies (Missing Amount and penalty rates) and Book Categories under System Setup, register Authors and Publishers, catalog titles with ISBNs and stock counts in Manage Books, and issue time-bound member passes with borrowing caps in Manage ICards. Borrowing starts in Manage Book Requests, where pending requests are Approved (spawning an active loan in Manage Book Issues and decrementing Available copies) or Rejected with a logged reason. Upon return, staff open the Return modal on the active Book Issue, select the physical Return Status (e.g., good, overdue, damaged, missing), and review the auto-calculated Total Fine Amount. Incurred penalties flow to Manage Book Fines, where clerks Approve/Reject or log settlement payments via the pre-filled Create Payment form.

```mermaid
flowchart TD
  A["System Setup: Fine Rules & Book Categories + Authors/Publishers"] --> B["Catalog Books (ISBN, Total Qty, Available) & Issue Member I-Cards"]
  B --> C["Submit Book Request (User + Book to Pending)"]
  C --> D{"Librarian Review"}
  D -->|"Reject"| E["Log Decline Reason & Close Request"]
  D -->|"Approve"| F["Create Book Issue (Issue Date, Due Date) & Decrement Stock"]
  F --> G["Process Book Return (Condition Status to Auto-Calculate Fine)"]
  G --> H["Collect, Approve or Waive Fine in Manage Book Fines"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Penalty & I-Card Policy Setup | Librarian saves Missing Amount/fine rates in Library Settings and issues an I-Card with Expiry Date and Book Limit | Stores system-wide penalty calculation rules and binds user borrowing eligibility and validity period | Fine engine adopts saved penalty amounts on future returns and I-Card displays in list/grid views filterable by Issue and Expiry dates |
| Book Request Adjudication | Librarian clicks Approve or Reject on a Pending row in Manage Book Requests | On Approve, transitions request status, records Approved Date, spawns an active Book Issue with Due Date, and updates book Available count; on Reject, logs decline reason | Circulation tables and 6-month Book Issues & Requests Trend chart update immediately |
| Return Condition & Auto-Fine Calculation | Desk assistant clicks Return on an Issued record and selects Return Status (condition/overdue/missing) | Evaluates overdue days past Due Date plus condition penalty rules from Library Settings to compute Total Fine Amount and restores Available stock if returned intact | Displays calculated Total Fine Amount for confirmation and automatically spawns a Pending fine record in Manage Book Fines when fine > 0 |
| Pre-Filled Fine Settlement | Clerk initiates payment on a Pending record in Manage Book Fines | Opens Create Payment modal pre-populated with Issue ID, User Name, Book Name, and Fine Amount to eliminate transcription errors | Records payment date/method, transitions Payment Status to Paid/Resolved, and updates financial dashboard totals |
| Multi-Facet Catalog Discovery | Staff applies Category, Author, Publisher, and Status filters in Manage Books | Executes relational filter across normalized bibliographic tables | Returns matching titles with live Available copy count and cover thumbnails |


### Documented State Transitions
- Status from the dropdown to indicate the condition of the returned book, and review the Total Fine Amount calcul

---

## 5. Changelog & Version History

- **Published:** 04 June 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Library Management Add-on : Library Management Updated |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Library Management Updated |
| `v6.4` | June 11th 2025 | Added | Add-on : Library Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Hard Enforcement of I-Card Book Limits, Expiry & Overdue Hold Blocks**
   Automatically enforce `Book Limit` quotas, `Expiry Date` validity, and unpaid `Manage Book Fines` thresholds at the moment a Book Request or Issue is created, plus add automated email/SMS alerts 2 days before Due Date and weekly on overdue books.

2. **[UX & UI] Barcode/ISBN/RFID Rapid Counter Scanner & Copy-Level Accession Numbers**
   Support USB/mobile barcode scanning for ISBNs and ICard IDs during rapid check-out/return, and track serialized physical copy accession IDs (`ISBN-C01`, `ISBN-C02`) so damage or missing-book history links to the exact physical volume.

3. **[Architecture & API] Member Self-Service OPAC Portal, Waitlist Hold Queue & ISBN Auto-Fetch**
   Add a member-facing OPAC (Online Public Access Catalog) where users search live shelf availability, join waitlists when Available = 0, and request online loan renewals, alongside OpenLibrary/Google Books ISBN lookup when cataloging new titles.

4. **[Security & Compliance] Fine Waiver Dual-Approval Audit Log & Core Accounting Fee Sync**
   Require supervisor approval and structured reason codes whenever a librarian waives or rejects a Pending fine in Manage Book Fines, and post collected fine receipts automatically into the Core Account ledger.

5. **[Master HRMS Integration] Auto-Provision Corporate Employee I-Cards & Offboarding Clearance Check**
   Automatically issue Library I-Cards when employees are onboarded in Master HRMS (or students in School Management) and add a mandatory automated Library Clearance check into Master HRMS Exit/Offboarding workflows to block final settlement if books remain unreturned or fines unpaid.
