# Contract — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/contract-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Contract – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, manage, and track contracts in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/contract-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Contract |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 583 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Contract |
| **Detected UI Actions** | Create, View |

---

## 2. End-to-End Functional Flow Explanation

Administrators first configure Contract Types (defining Name and Active/Inactive status) before sales or legal teams create agreements via the Manage Contracts page, specifying Subject, Value, Start/End Dates, Status, Contract Type, and Assigned Users. Once created, collaborators attach supporting documents and exchange review comments inside the contract workspace, while both the internal authorized representative and external client execute built-in digital signatures to capture an auditable agreement record. Throughout the contract's active term, the Manage Contracts table automatically renders elapsed-time progress bars and surfaces agreements nearing expiration in the Expiring Soon summary card, allowing owners to update status to Accepted/Closed or duplicate expiring contracts to initiate renewals.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Active Contract Types"] --> B["Create Contract with Value and Dates"]
  B --> C["Assign Users, Attach Files and Comment"]
  C --> D["Capture Company and Client Digital Signatures"]
  D --> E{"Agreement Outcome"}
  E -->|"Signed"| F["Status Accepted and Track Duration Progress"]
  E -->|"Rejected"| G["Status Declined"]
  F --> H["Flag in Expiring Soon and Duplicate for Renewal"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Contract Type Administration | Admin creates a Contract Type with Active status or clicks a type's Contract Count | Persists the taxonomy entry and updates counts across All, Active, and Inactive filter tabs | Makes the active type selectable in contract forms; clicking its count navigates to a pre-filtered list of matching contracts |
| Contract Creation & KPI Update | User submits Create Contract form with Subject, Value, Start/End Dates, Type, Status, and Assigned Users | Generates Contract Number, calculates total duration days, and evaluates expiry window proximity | Adds the row to Manage Contracts and increments the corresponding summary cards (Total, Pending/Accepted, or Expiring Soon) |
| Duration Progress Rendering | User views the Manage Contracts table | Computes elapsed percentage from Start Date to current date relative to End Date | Displays an inline visual progress bar next to each contract's duration span |
| Dual-Party Signature Capture | Company representative and client draw/confirm digital signatures on the contract | Stores verified signature assets with signer metadata and timestamps in the contract audit trail | Embeds both signatures onto the contract document view and enables status progression to Accepted |
| Renewal Duplication | Owner triggers Duplicate on an expiring or closed contract | Clones contract terms, type, and structure into a fresh Pending contract draft with a new contract number | Opens or lists the duplicated agreement ready for revised renewal dates and fresh signatures |



### Documented Lifecycle & Status Transitions
- Status from the dropdown (Pending, Accepted, Closed, Declined), select the Contract Type, and assign Users

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Contract Management Add-On lets you create, track, and manage contracts from start to finish, including status updates, renewals, attachments, comments, and signatures, all in one place. Summary cards and progress bars give you a quick overview of contract health and upcoming expirations, while search and filters help you find what you need fast. You can also save time by converting contracts into reusable templates or duplicating existing ones and keeping everything organized using custom contract types.

### How To Install the Add-On?

To Set Up the Contract Add-On, you can follow this link: Setup Add-On.

### How To Use The Contract Add-On ?


#### Manage Contracts

- To create a new contract, click the “Create” button at the top of the Manage Contracts page. Enter a Subject, Value, start date or End Date, select Status from the dropdown (Pending, Accepted, Closed, Declined), select the Contract Type, and assign Users. If needed, create a new type using Create contract type (comes from the contract type section); the same applies for adding a new user via “Create user” (comes from the user management).
- At the top of the page, summary cards display an overview of your contracts at a glance: Total Contracts, Pending, Accepted, Closed, Declined, and Expiring Soon (contracts ending within 30 days).
- The contracts table displays each contract’s icon, Contract Number, Subject, and Contract Type, along with the Assigned User, Status, Duration (with Start Date, End Date, and Total Duration), Value, and available Actions.
- Each contract’s Duration includes a progress bar showing what percentage of the contract has been completed, automatically calculated and updated based on the Start Date and End Date. The Status column shows a dropdown so you can update a contract’s status directly from the list (Pending, Accepted, Closed, Declined).
- Use the search bar to find specific contracts. Click the “Filters” button to expand the filter panel, where you can filter by Type, User, and Date Range. After selecting your filters, click “Apply” to view the filtered results or “Clear” to reset them.
- Under Actions, you can perform several tasks on each contract:

- **UI Screenshot:** `contract-dash1.webp` — contract ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash1.webp))

- **UI Screenshot:** `contract-dash2.webp` — contract ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash2.webp))

- When you click the View button, you can see the detail page, where key figures, Contract Value, Start Date, End Date, Duration, and Days Remaining, are displayed at the top alongside its current Status.
- The left panel of the contract detail page shows the Contract Details (Client, Contract Number, Contract Type, and Created Date) and the Signatures section, listing who has signed and when.
- The contract detail page is organized into five tabs: Details, Attachments, Comments, Notes, and Renewals.

- **UI Screenshot:** `contract-dash3.webp` — contract ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash3.webp))

#### Contract Type

- To create a new contract type, click the green “Create” button at the top of the contract type page. Enter a Name and toggle its Status (Active or Inactive) using the switch.
- In the Manage Contract Types page, the table displays each contract type’s Name, Contract Count, and Status (Active or Inactive). Both the Name and Contract Count columns can be sorted by clicking the arrows next to their headers.
- You can use the search bar to find a contract type. You can filter the list using the “All”, “Active”, and “Inactive” tabs, each showing a count of how many contract types fall under it.
- The Contract Count shows how many contracts are currently using that type. Clicking the count for an Active contract type takes you to a filtered view of all contracts associated with it.
- Under Actions, you can click the edit button to update a contract type’s details or the delete button to remove it.

- **UI Screenshot:** `contract-dash4.webp` — contract ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 4 documentation images, the Contract UI is compact and KPI-driven: six top status cards sit above a rich Manage Contracts table featuring contract icons, Contract Number, Subject, Type, Assigned User, Status badges, and inline duration progress bars. The companion Contract Type page offers All/Active/Inactive count tabs, sortable columns, and toggle switches, updated through v8.2 for responsive layout consistency.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Contracts | `contract-dash1.webp` | contract | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash1.webp) |
| 2 | Manage Contracts | `contract-dash2.webp` | contract | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash2.webp) |
| 3 | Manage Contracts | `contract-dash3.webp` | contract | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash3.webp) |
| 4 | Contract Type | `contract-dash4.webp` | contract | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/contract-dash/contract-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 8
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Contract Template Add-on : Contract Template Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Contract Add-on : Contract Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Contract Add-on : Contract Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Contract Template Add-on : Contract Template Updated
- **v7.7** (June 16th 2026) [Updated]: UI Improvements in Contract Add-on : Contract Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Contract Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Contract Template Added
- **v1.3** (Jun 30th 2023) [Added]: Add-on : Contract Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Cryptographic E-Signature Sealing and Signer Verification

Upgrade basic canvas signature capture with SHA-256 document hashing, immutable PDF sealing post-signature, IP/user-agent/OTP signer verification, and eIDAS/ESIGN-compliant completion certificates.

### 6.2 [Workflow & Automation] Automated Expiry Reminders and Multi-Step Approval Gates

Add configurable 90/60/30-day automated renewal reminders to account owners and legal reviewers, plus pre-signature value-threshold approval routing before contracts can be sent to external clients.

### 6.3 [UX & UI] Inline Clause Redlining and Side-by-Side Version Diffing

Introduce tracked-changes negotiation and version comparison inside the contract workspace so comments and revisions are bound to specific clauses rather than unstructured comment threads.

### 6.4 [Architecture & API] Billing and Recurring Invoice Auto-Trigger on Acceptance

Emit a domain event when a contract transitions to Accepted so Finance can automatically spawn linked Retainers, Recurring Invoices, or Project budgets with matching contract values and billing schedules.

### 6.5 [Master HRMS Integration] Employment, NDA, and Contractor Agreement Lifecycle Sync

Connect Contract records directly to Master HRMS employee onboarding, probation confirmations, and vendor contractor profiles so signed employment letters and fixed-term renewals automatically update employee contract end dates.
