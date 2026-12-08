# Signature — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Signature |
| **Full Marketplace Title** | Signature – Dash SaaS Add-On |
| **SEO Positioning Headline** | Electronic Signature Software for Online Document Approval |
| **Slug / Product ID** | `signature-dash-saas-add-on` (WP ID: `22280`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #107 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 45 sales · 4.7/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 May 2025 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/signature-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/signature-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Signature |
| **Captured Media Assets** | 10 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 477 Words |

---

## 2. Core Add-On Function

Adds role-permissioned electronic signature capture directly onto commercial and field documents in WorkDo Dash SaaS—specifically Sales Invoices, Purchase Invoices/Orders, and Construction Site partner documents. It enables companies, authorized customers, vendors, and construction partners to draw and commit a one-time signature via an inline modal, embeds the signature visibly in document detail views, and permanently stamps it into downloadable PDF outputs for verifiable transaction acceptance.

### Primary Roles & Actors
- **Company Administrator / Authorized Signatory**
- **Customer (Permissioned Role)**
- **Procurement Officer / Vendor Signatory**
- **Construction Partner**

### Key Functional Capabilities
- Global activation toggle inside General Settings that conditionally injects signature action buttons across Sales Invoice, Purchase List, and Construction Sites pages
- Interactive signature pad pop-up supporting draw/add, clear (reset canvas), cancel, and irreversible one-time 'Sign' submission per user
- Asymmetric RBAC enforcement: Company signs Sales and Purchase documents unconditionally, Customers require explicit role-level signature permission, and Construction Sites restrict signing exclusively to permissioned Construction Partners
- Visual signature rendering inside the document 'View' detail screen alongside automatic embedding of captured signatures into generated PDF invoice downloads
- Clear per-document signing status indicators preventing duplicate signing by the same user

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Invoice`

---

## 3. High-Level Add-On Flow

Setup requires the Company Admin to navigate to General Settings, turn on the Signature toggle, and grant role-based signature permissions to Customer or Construction Partner roles where external sign-off is desired. Once active, a signature button automatically appears in the Action column of Sales Invoices, Purchase lists, and Construction Site documents. When an authorized user clicks the Signature action, a signature canvas pop-up opens allowing them to draw their signature, clear mistakes, cancel, or click Sign to commit. The backend enforces a strict single-signature-per-user rule, locks further edits for that signer, and persists the signature asset linked to the document. Thereafter, any stakeholder clicking View on the Sales Invoice, Purchase record, or Construction document sees the recorded signature status and image, and downloading the invoice as a PDF renders the embedded signature directly on the printable document.

```mermaid
flowchart TD
  A["Enable Signature Toggle in General Settings"] --> B["Assign Customer & Construction Partner Role Permissions"]
  B --> C["Open Sales Invoice, Purchase List or Construction Site Document"]
  C --> D{"Verify User Role & Single-Sign Eligibility"}
  D -->|"Unauthorized or Already Signed"| E["Hide Action or Block Duplicate Signature"]
  D -->|"Authorized First Sign"| F["Open Signature Modal: Draw, Clear, Cancel or Sign"]
  F --> G["Persist Signature Image Linked to Document & User"]
  G --> H["Render Signature in Document View & Embedded PDF Download"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Module Activation | Company Admin toggles Signature ON in General Settings | Updates tenant feature configuration flag scanned by Sales, Purchase, and Construction module action templates | Injects the Signature action icon into the Action column of supported document list pages |
| Role-Based Signatory Authorization Check | Company user, Customer, or Construction Partner views a Sales Invoice, Purchase record, or Construction Site page | Evaluates document domain rules (Company auto-allowed on Sales/Purchase; Customer/Partner require granted role permission; Company blocked from signing Construction Site partner section) and checks prior sign record | Conditionally renders or hides the Signature trigger button so only eligible unsigned parties can invoke the canvas |
| Canvas Capture & Single-Sign Commit | User draws a signature in the modal pop-up, optionally clicks Clear to redraw, and submits Sign | Validates non-empty canvas stroke data, verifies the user has not already signed this document, saves signature image/payload with user and document foreign keys | Closes modal, updates document signing status indicator, and disables repeat signing for that user |
| Document View & PDF Stamping | Any authorized user clicks View or Download PDF on a signed Sales or Purchase Invoice | Fetches persisted signature assets for company/customer/vendor signatories and composites them into the HTML View template and PDF renderer | Displays crisp signature blocks in the browser View screen and embeds them inside the generated PDF file |


---

## 5. Changelog & Version History

- **Published:** 06 May 2025 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Signature Add-on : Signature Updated |
| `v6.3` | May 14th 2025 | Added | Add-on : Signature Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Cryptographic Document Hash, Timestamp, IP Audit Certificate, and Post-Sign Locking**
   Drawing an image onto an invoice without cryptographic sealing leaves signed invoices vulnerable to post-signature amount/line-item tampering and falls short of eIDAS/ESIGN evidentiary standards. Compute a SHA-256 hash of the PDF payload at signing time, lock the invoice against edits once signed, and append a Certificate of Completion capturing signer email, UTC timestamp, IP address, and user-agent.

2. **[Workflow & Automation] Introduce Multi-Step Sequential Signing Envelopes and Automated Sign-Request Reminders**
   Currently customers or construction partners must manually log in and discover unsigned records. Add email/SMS signature invitation links with sequential routing order (e.g., Company Manager signs first, then Customer countersigns) and automated follow-up reminders for pending signatures.

3. **[UX & UI] Support Typed/Uploaded Signature Styles and Explicit Decline-with-Reason Flow**
   Desktop users often struggle with mouse-drawn signatures, and users who spot an invoice error can only Cancel without notifying the issuer. Offer draw/type/upload signature modes plus a 'Decline to Sign' button requiring a reason comment that alerts the invoice creator.

4. **[Master HRMS Integration] Extend E-Signature Engine to Offer Letters, Employment Contracts, Policy Handbooks & Exit Clearances**
   WorkDo's Signature add-on is scoped only to Sales/Purchase invoices and Construction Sites. In Master HRMS, generalize this e-sign service into a polymorphic document-signing layer for Offer Letters, NDAs, Salary Revision Letters, Promotion Orders, Warning Notices, and Full-and-Final Settlement receipts.
