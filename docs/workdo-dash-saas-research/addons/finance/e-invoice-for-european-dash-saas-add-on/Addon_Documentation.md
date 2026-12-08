# E-Invoice for European — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/e-invoice-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | E-Invoice – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to generate e-invoices and manage billing records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/e-invoice-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=EInvoice |
| **Documented Sections** | 4 |
| **Documentation Word Count** | 396 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Invoice, Workflow |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators configure the add-on once inside System Settings -> E-Invoice Setting by entering the organization's official Electronic Address, Company ID, Electronic Address Scheme, and Company ID Scheme aligned with regional EU mandates. Enabling the add-on simultaneously extends Customer profile records with buyer electronic address fields. When billing teams create an invoice for an EU customer, the system pulls both seller scheme configuration and buyer electronic addressing automatically; clicking the one-click e-invoice generate/download action serializes the invoice payload into a structured, standards-compliant XML document ready for submission to national portals or PEPPOL access points.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable E-Invoice for European Add-On"] --> B["Configure Company Electronic Address and ID Schemes"]
  B --> C["Populate Customer Electronic Address Fields"]
  C --> D["Create Standard Customer Invoice"]
  D --> E["Click Generate E-Invoice XML Action"]
  E --> F["Serialize Seller, Buyer, Line Items and Tax to XML"]
  F --> G["Download Compliant XML for EU Submission"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Company Compliance Setup | Admin enters Electronic Address, Company ID, and both Scheme codes in System Settings and saves | Stores organization-level e-invoicing identifiers and activates customer electronic address fields across the tenant | Persists configuration confirmation and exposes electronic address attributes on customer create/edit forms |
| Customer Profile Enrichment | Billing clerk updates a customer record with buyer electronic address details | Binds the customer's electronic endpoint metadata to their billing entity profile | Automatically populates buyer electronic addressing whenever invoices are generated for that customer |
| XML E-Invoice Transformation | User clicks Generate / Download E-Invoice on a finalized invoice | Reads company scheme config, customer electronic address, line items, VAT breakdowns, and totals, mapping them into standardized XML nodes | Triggers immediate browser download of the structured XML e-invoice file |
| Missing Scheme Pre-Check | User attempts XML export without complete company or customer e-invoice settings | Validates presence of required seller and buyer addressing fields prior to serialization | Prompts the user to complete missing System Settings or Customer electronic address parameters to prevent invalid regulatory XML |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The E-Invoice Integration system is a comprehensive electronic invoicing platform that enables businesses to configure, generate, and export standardized electronic invoices in XML format for regulatory compliance. This system consists of two main components: the System Settings module where you configure your organization’s electronic invoicing parameters, and the invoice generation process that integrates with customer management. The system automatically enhances customer records with electronic invoicing fields and enables one-click generation of compliant XML invoices. When properly configured, the system streamlines the entire electronic invoicing workflow from customer setup through invoice creation and XML export for submission to regulatory authorities.

### How To Install The Add-On?

To Set Up the E-Invoice Add-On, you can follow this link: Setup Add-On.

### How To Use The E-Invoice Add-On?


#### E-Invoice Configuration

- To set up electronic invoicing for your organization, navigate to the System Settings module and locate the E-Invoice Setting section. Click on the E-Invoice Setting option to access the configuration form where you will enter your organization’s electronic invoicing details.
- Enter your Electronic Address in the designated field – this is your organization’s official electronic address used for e-invoicing purposes. Next, input your Company ID, which is your unique company identifier for electronic invoicing systems.
- Then specify your Electronic Address Scheme, which defines the format or standard used for your electronic address. Finally, enter your Company ID Scheme, which indicates the identification system or standard used for your company ID.

- **UI Screenshot:** `e-invoice-for-european-dash1.webp` — e-invoice dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/e-invoice-for-european-dash/e-invoice-for-european-dash1.webp))

- These configuration settings are essential for generating compliant electronic invoices and must be completed accurately according to your country’s or region’s electronic invoicing regulations.
- Once saved, these settings will be used automatically when generating e-invoices for customers, ensuring all invoices contain the proper electronic addressing and identification information required for regulatory compliance.

- **UI Screenshot:** `e-invoice-for-european-dash2.webp` — e-invoice dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/e-invoice-for-european-dash/e-invoice-for-european-dash2.webp))

- This configuration directly connects to the customer management and invoice generation process, as the system will use these settings along with customer electronic address information to create compliant XML invoices that can be submitted to electronic invoicing networks or regulatory authorities.
- When customers are created in the system after this configuration is complete, the system automatically adds Electronic Address and Electronic Address Scheme fields to each customer record.
- By selecting a customer with this electronic addressing information, you can generate invoices and then click the “Generate E-Invoice” button to download the invoice export in XML format, creating a seamless workflow from customer management through compliant electronic invoice delivery.

- **UI Screenshot:** `e-invoice-for-european-dash3.webp` — e-invoice dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/e-invoice-for-european-dash/e-invoice-for-european-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product images and 3 documentation images, E-Invoice for European is an intentionally minimal compliance overlay: it adds a focused four-field E-Invoice Setting card inside System Settings, appends electronic addressing inputs to Customer profiles, and surfaces a one-click XML generation/download button on invoice views without adding separate standalone menu trees.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | E-Invoice Configuration | `e-invoice-for-european-dash1.webp` | e-invoice dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/e-invoice-for-european-dash/e-invoice-for-european-dash1.webp) |
| 2 | E-Invoice Configuration | `e-invoice-for-european-dash2.webp` | e-invoice dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/e-invoice-for-european-dash/e-invoice-for-european-dash2.webp) |
| 3 | E-Invoice Configuration | `e-invoice-for-european-dash3.webp` | e-invoice dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/e-invoice-for-european-dash/e-invoice-for-european-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 September 2023 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v2.7** (September 22nd 2023) [Added]: Add-on : E-Invoice Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] EN 16931 / XSD Schematron Validation and Multi-Profile Support

Run strict server-side XSD and EN 16931 Schematron validation (supporting UBL 2.1, CII, XRechnung, Factur-X/ZUGFeRD, and FatturaPA profiles) prior to export, surfacing human-readable field errors before invoices are sent to tax authorities.

### 6.2 [Architecture & API] Direct PEPPOL Access Point Transmission and Status Webhooks

Move beyond manual XML file download by integrating an automated PEPPOL Access Point / national gateway connector (e.g., Chorus Pro, SDI, KSeF) that dispatches XML programmatically and tracks Delivered/Accepted/Rejected clearance statuses.

### 6.3 [Workflow & Automation] Credit Note XML Generation and Inbound E-Invoice Parsing

Support compliant XML generation for Credit Notes and corrective invoices, and add an inbound XML parser so vendor e-invoices can auto-populate Purchase Invoices with zero manual keying.

### 6.4 [UX & UI] ISO 6523 / EAS Scheme Picker Dropdowns and Human-Readable Preview

Replace free-text Electronic Address Scheme and Company ID Scheme inputs with searchable official ISO 6523 / PEPPOL EAS code dropdowns, plus a visual HTML preview of the rendered XML payload.

### 6.5 [Master HRMS Integration] Cross-Border EU Contractor Self-Billing E-Invoice Compliance

Reuse the EU XML e-invoicing engine within Master HRMS to produce compliant electronic self-billing invoices and VAT-compliant cross-border statements for European freelance contractors and staffing agencies.
