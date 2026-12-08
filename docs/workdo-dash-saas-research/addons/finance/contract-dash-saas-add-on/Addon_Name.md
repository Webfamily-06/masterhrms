# Contract — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Contract |
| **Full Marketplace Title** | Contract – Dash SaaS Add-On |
| **SEO Positioning Headline** | Contract Management Software for Agreement Lifecycles |
| **Slug / Product ID** | `contract-dash-saas-add-on` (WP ID: `2925`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #9 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 236 sales · 4.8/5 (14 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/contract-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/contract-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Contract |
| **Captured Media Assets** | 5 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 583 Words |

---

## 2. Core Add-On Function

The Contract Add-On manages the full lifecycle of commercial and operational agreements in WorkDo Dash SaaS—from drafting and categorization through collaborative commentary, file attachments, dual-party digital signing, duration tracking, and renewal via duplication. It eliminates external signature tools for routine agreements while giving managers instant visibility into contract pipelines and upcoming expirations.

### Primary Roles & Actors
- **Sales Account Executive**
- **Legal & Contracts Administrator**
- **Client / External Signatory**
- **Company Director / Authorized Signer**
- **HR Operations Manager**

### Key Functional Capabilities
- End-to-end contract lifecycle management across Pending, Accepted, Closed, and Declined statuses with value, start/end dates, and assigned owner tracking
- Six-metric executive status bar tracking Total Contracts, Pending, Accepted, Closed, Declined, and Expiring Soon agreements
- Automated duration progress bars computing percentage elapsed between Start Date and End Date directly inside the contracts table
- Built-in dual-party verified digital signature capture storing both company and client signatures with an audit trail
- In-record collaboration workspace supporting file attachments, threaded comments, notes, and one-click contract duplication for renewals
- Configurable Contract Type taxonomy with Active/Inactive toggles, sortable contract usage counts, and clickable drill-down filters

### Cross-Module Ecosystem Touchpoints
`Contract`

---

## 3. High-Level Add-On Flow

Administrators first configure Contract Types (defining Name and Active/Inactive status) before sales or legal teams create agreements via the Manage Contracts page, specifying Subject, Value, Start/End Dates, Status, Contract Type, and Assigned Users. Once created, collaborators attach supporting documents and exchange review comments inside the contract workspace, while both the internal authorized representative and external client execute built-in digital signatures to capture an auditable agreement record. Throughout the contract's active term, the Manage Contracts table automatically renders elapsed-time progress bars and surfaces agreements nearing expiration in the Expiring Soon summary card, allowing owners to update status to Accepted/Closed or duplicate expiring contracts to initiate renewals.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Contract Type Administration | Admin creates a Contract Type with Active status or clicks a type's Contract Count | Persists the taxonomy entry and updates counts across All, Active, and Inactive filter tabs | Makes the active type selectable in contract forms; clicking its count navigates to a pre-filtered list of matching contracts |
| Contract Creation & KPI Update | User submits Create Contract form with Subject, Value, Start/End Dates, Type, Status, and Assigned Users | Generates Contract Number, calculates total duration days, and evaluates expiry window proximity | Adds the row to Manage Contracts and increments the corresponding summary cards (Total, Pending/Accepted, or Expiring Soon) |
| Duration Progress Rendering | User views the Manage Contracts table | Computes elapsed percentage from Start Date to current date relative to End Date | Displays an inline visual progress bar next to each contract's duration span |
| Dual-Party Signature Capture | Company representative and client draw/confirm digital signatures on the contract | Stores verified signature assets with signer metadata and timestamps in the contract audit trail | Embeds both signatures onto the contract document view and enables status progression to Accepted |
| Renewal Duplication | Owner triggers Duplicate on an expiring or closed contract | Clones contract terms, type, and structure into a fresh Pending contract draft with a new contract number | Opens or lists the duplicated agreement ready for revised renewal dates and fresh signatures |


### Documented State Transitions
- Status from the dropdown (Pending, Accepted, Closed, Declined), select the Contract Type, and assign Users

---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Contract Template Add-on : Contract Template Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Contract Add-on : Contract Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Contract Add-on : Contract Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Contract Template Add-on : Contract Template Updated |
| `v7.7` | June 16th 2026 | Updated | UI Improvements in Contract Add-on : Contract Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Contract Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Contract Template Added |
| `v1.3` | Jun 30th 2023 | Added | Add-on : Contract Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Cryptographic E-Signature Sealing and Signer Verification**
   Upgrade basic canvas signature capture with SHA-256 document hashing, immutable PDF sealing post-signature, IP/user-agent/OTP signer verification, and eIDAS/ESIGN-compliant completion certificates.

2. **[Workflow & Automation] Automated Expiry Reminders and Multi-Step Approval Gates**
   Add configurable 90/60/30-day automated renewal reminders to account owners and legal reviewers, plus pre-signature value-threshold approval routing before contracts can be sent to external clients.

3. **[UX & UI] Inline Clause Redlining and Side-by-Side Version Diffing**
   Introduce tracked-changes negotiation and version comparison inside the contract workspace so comments and revisions are bound to specific clauses rather than unstructured comment threads.

4. **[Architecture & API] Billing and Recurring Invoice Auto-Trigger on Acceptance**
   Emit a domain event when a contract transitions to Accepted so Finance can automatically spawn linked Retainers, Recurring Invoices, or Project budgets with matching contract values and billing schedules.

5. **[Master HRMS Integration] Employment, NDA, and Contractor Agreement Lifecycle Sync**
   Connect Contract records directly to Master HRMS employee onboarding, probation confirmations, and vendor contractor profiles so signed employment letters and fixed-term renewals automatically update employee contract end dates.
