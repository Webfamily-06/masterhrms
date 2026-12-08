# Signature — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/signature-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Signature – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, manage, and use digital signatures in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/signature-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Signature |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 477 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Account, Sales, Invoice |
| **Detected UI Actions** | View |

---

## 2. End-to-End Functional Flow Explanation

Setup requires the Company Admin to navigate to General Settings, turn on the Signature toggle, and grant role-based signature permissions to Customer or Construction Partner roles where external sign-off is desired. Once active, a signature button automatically appears in the Action column of Sales Invoices, Purchase lists, and Construction Site documents. When an authorized user clicks the Signature action, a signature canvas pop-up opens allowing them to draw their signature, clear mistakes, cancel, or click Sign to commit. The backend enforces a strict single-signature-per-user rule, locks further edits for that signer, and persists the signature asset linked to the document. Thereafter, any stakeholder clicking View on the Sales Invoice, Purchase record, or Construction document sees the recorded signature status and image, and downloading the invoice as a PDF renders the embedded signature directly on the printable document.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Module Activation | Company Admin toggles Signature ON in General Settings | Updates tenant feature configuration flag scanned by Sales, Purchase, and Construction module action templates | Injects the Signature action icon into the Action column of supported document list pages |
| Role-Based Signatory Authorization Check | Company user, Customer, or Construction Partner views a Sales Invoice, Purchase record, or Construction Site page | Evaluates document domain rules (Company auto-allowed on Sales/Purchase; Customer/Partner require granted role permission; Company blocked from signing Construction Site partner section) and checks prior sign record | Conditionally renders or hides the Signature trigger button so only eligible unsigned parties can invoke the canvas |
| Canvas Capture & Single-Sign Commit | User draws a signature in the modal pop-up, optionally clicks Clear to redraw, and submits Sign | Validates non-empty canvas stroke data, verifies the user has not already signed this document, saves signature image/payload with user and document foreign keys | Closes modal, updates document signing status indicator, and disables repeat signing for that user |
| Document View & PDF Stamping | Any authorized user clicks View or Download PDF on a signed Sales or Purchase Invoice | Fetches persisted signature assets for company/customer/vendor signatories and composites them into the HTML View template and PDF renderer | Displays crisp signature blocks in the browser View screen and embeds them inside the generated PDF file |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Signature Management Add-On enables seamless management of digital signatures for sales and purchase documents. It allows companies to manage and control the signing process for both invoices and purchase orders. The Add-On ensures that signatures are collected from authorized users, including vendors and customers, based on predefined permissions. It provides a straightforward method for recording, viewing, and downloading signed documents, with clear status indicators for signed and unsigned documents. This solution enhances the efficiency and security of transaction approvals, offering a streamlined approach to managing electronic signatures throughout the purchasing and invoicing workflows.

### How to Install the Add-On?

To Set Up the Signature Add-On, you can follow this link: Setup Add-On.

### How to Use the Signature Management Add-On?

- Go to the general settings, and enable the signature toggle to activate the Add-On. The signature Add-On will be available on the dedicated pages.

#### Sales Invoice

- The company can click on this button to add its signature without needing any special permission.
- The customer can also sign the invoice, but only if the company has given signature permission to the customer’s role.
- If you click on the signature button given in the action column, a pop-up will be opened where you can add the signature, clear it out if it is wrong, cancel it if you want, and if you click on the sign, the signature will be recorded easily.
- Note that each user can only add their signature once.
- You can see the signature by clicking the View button. Additionally, the signature will be displayed when you download the invoice as a PDF.
- The customer must log in using their own account to add the signature.
- If the customer has not signed the purchase yet, the system will show the status as “Not Signed.”

- **UI Screenshot:** `signature-dash1.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash1.webp))

- **UI Screenshot:** `signature-dash2.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash2.webp))

- **UI Screenshot:** `signature-dash3.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash3.webp))

- **UI Screenshot:** `signature-dash4.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash4.webp))

#### Purchase Signature

- On the purchase list page, you’ll find the signature option in the action column. Click it to add your signature. A pop-up will be opened where you can add the signature, clear it out if it is wrong, cancel it if you want, and if you click on the sign, the signature will be recorded easily.
- Note that each user can only add their signature once.
- You can see the signature by clicking the View button. Additionally, the signature will be displayed when you download the invoice as a PDF.
- The signature option will appear beside the purchase, and the company can use it anytime, as no permission is needed.
- Vendors can sign the purchase after logging into the system, but only if the company has allowed them to sign by giving permission to their role.
- The vendor will see the signature option once they are logged in and the Add-On is active.
- If the vendor does not sign the purchase, it will clearly show as “Not Signed.”
- This helps in completing the purchase process with the company’s official approval.

- **UI Screenshot:** `signature-dash5.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash5.webp))

- **UI Screenshot:** `signature-dash6.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash6.webp))

- **UI Screenshot:** `signature-dash7.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash7.webp))

- **UI Screenshot:** `signature-dash8.webp` — signature ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** With 10 product screenshots and 8 documentation screenshots, Signature operates as a non-intrusive cross-cutting UI overlay rather than a standalone multi-page module. Its footprint consists of a General Settings toggle, role permission checkboxes, an action-column signature button inside existing invoice/purchase/construction tables, a focused drawing-canvas pop-up modal (Add, Clear, Cancel, Sign), and signature footer blocks rendered in document previews and PDF printouts (recently enhanced for responsive and RTL layouts).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Sales Invoice | `signature-dash1.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash1.webp) |
| 2 | Sales Invoice | `signature-dash2.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash2.webp) |
| 3 | Sales Invoice | `signature-dash3.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash3.webp) |
| 4 | Sales Invoice | `signature-dash4.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash4.webp) |
| 5 | Purchase Signature | `signature-dash5.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash5.webp) |
| 6 | Purchase Signature | `signature-dash6.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash6.webp) |
| 7 | Purchase Signature | `signature-dash7.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash7.webp) |
| 8 | Purchase Signature | `signature-dash8.webp` | signature | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/signature-dash/signature-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 May 2025 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Signature Add-on : Signature Updated
- **v6.3** (May 14th 2025) [Added]: Add-on : Signature Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Cryptographic Document Hash, Timestamp, IP Audit Certificate, and Post-Sign Locking

Drawing an image onto an invoice without cryptographic sealing leaves signed invoices vulnerable to post-signature amount/line-item tampering and falls short of eIDAS/ESIGN evidentiary standards. Compute a SHA-256 hash of the PDF payload at signing time, lock the invoice against edits once signed, and append a Certificate of Completion capturing signer email, UTC timestamp, IP address, and user-agent.

### 6.2 [Workflow & Automation] Introduce Multi-Step Sequential Signing Envelopes and Automated Sign-Request Reminders

Currently customers or construction partners must manually log in and discover unsigned records. Add email/SMS signature invitation links with sequential routing order (e.g., Company Manager signs first, then Customer countersigns) and automated follow-up reminders for pending signatures.

### 6.3 [UX & UI] Support Typed/Uploaded Signature Styles and Explicit Decline-with-Reason Flow

Desktop users often struggle with mouse-drawn signatures, and users who spot an invoice error can only Cancel without notifying the issuer. Offer draw/type/upload signature modes plus a 'Decline to Sign' button requiring a reason comment that alerts the invoice creator.

### 6.4 [Master HRMS Integration] Extend E-Signature Engine to Offer Letters, Employment Contracts, Policy Handbooks & Exit Clearances

WorkDo's Signature add-on is scoped only to Sales/Purchase invoices and Construction Sites. In Master HRMS, generalize this e-sign service into a polymorphic document-signing layer for Offer Letters, NDAs, Salary Revision Letters, Promotion Orders, Warning Notices, and Full-and-Final Settlement receipts.
