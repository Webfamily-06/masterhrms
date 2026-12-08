# E-Invoice for European — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | E-Invoice for European |
| **Full Marketplace Title** | E-Invoice for European – Dash SaaS Add-On |
| **SEO Positioning Headline** | European E-Invoicing Software for EU Compliance Rules |
| **Slug / Product ID** | `e-invoice-for-european-dash-saas-add-on` (WP ID: `3918`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #48 of 328 |
| **Price** | $9 |
| **Sales & Rating** | 112 sales · 4.9/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 September 2023 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/e-invoice-for-european-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/e-invoice-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=EInvoice |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 4 Sections · 396 Words |

---

## 2. Core Add-On Function

The E-Invoice for European Add-On enables WorkDo Dash SaaS tenants operating in EU jurisdictions to produce standardized, machine-readable XML electronic invoices compliant with European e-invoicing address and identifier schemes (such as PEPPOL/EN 16931 conventions). By embedding electronic addressing metadata into both company system settings and customer master profiles, it provides one-click compliant XML generation directly from standard billing workflows.

### Primary Roles & Actors
- **EU Finance & Tax Compliance Officer**
- **Accounts Receivable Billing Specialist**
- **Company System Administrator**
- **B2B / Public-Sector Customer Accounting Team**

### Key Functional Capabilities
- Centralized E-Invoice Setting panel under System Settings capturing Electronic Address, Company ID, Electronic Address Scheme, and Company ID Scheme
- Automatic schema extension of Customer master records to store buyer electronic addressing attributes required for EU e-invoicing
- Automated transformation of structured WorkDo invoice data (seller identifiers, buyer electronic address, line items, taxes, totals) into standardized XML files
- One-click e-invoice XML generation and download directly from customer invoices without external conversion middleware
- Pre-populated customer parameter binding minimizing manual re-entry and formatting mistakes during regulatory filing

### Cross-Module Ecosystem Touchpoints
`Invoice` · `Workflow`

---

## 3. High-Level Add-On Flow

Administrators configure the add-on once inside System Settings -> E-Invoice Setting by entering the organization's official Electronic Address, Company ID, Electronic Address Scheme, and Company ID Scheme aligned with regional EU mandates. Enabling the add-on simultaneously extends Customer profile records with buyer electronic address fields. When billing teams create an invoice for an EU customer, the system pulls both seller scheme configuration and buyer electronic addressing automatically; clicking the one-click e-invoice generate/download action serializes the invoice payload into a structured, standards-compliant XML document ready for submission to national portals or PEPPOL access points.

```mermaid
flowchart TD
  A["Enable E-Invoice for European Add-On"] --> B["Configure Company Electronic Address and ID Schemes"]
  B --> C["Populate Customer Electronic Address Fields"]
  C --> D["Create Standard Customer Invoice"]
  D --> E["Click Generate E-Invoice XML Action"]
  E --> F["Serialize Seller, Buyer, Line Items and Tax to XML"]
  F --> G["Download Compliant XML for EU Submission"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Company Compliance Setup | Admin enters Electronic Address, Company ID, and both Scheme codes in System Settings and saves | Stores organization-level e-invoicing identifiers and activates customer electronic address fields across the tenant | Persists configuration confirmation and exposes electronic address attributes on customer create/edit forms |
| Customer Profile Enrichment | Billing clerk updates a customer record with buyer electronic address details | Binds the customer's electronic endpoint metadata to their billing entity profile | Automatically populates buyer electronic addressing whenever invoices are generated for that customer |
| XML E-Invoice Transformation | User clicks Generate / Download E-Invoice on a finalized invoice | Reads company scheme config, customer electronic address, line items, VAT breakdowns, and totals, mapping them into standardized XML nodes | Triggers immediate browser download of the structured XML e-invoice file |
| Missing Scheme Pre-Check | User attempts XML export without complete company or customer e-invoice settings | Validates presence of required seller and buyer addressing fields prior to serialization | Prompts the user to complete missing System Settings or Customer electronic address parameters to prevent invalid regulatory XML |


---

## 5. Changelog & Version History

- **Published:** 26 September 2023 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v2.7` | September 22nd 2023 | Added | Add-on : E-Invoice Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] EN 16931 / XSD Schematron Validation and Multi-Profile Support**
   Run strict server-side XSD and EN 16931 Schematron validation (supporting UBL 2.1, CII, XRechnung, Factur-X/ZUGFeRD, and FatturaPA profiles) prior to export, surfacing human-readable field errors before invoices are sent to tax authorities.

2. **[Architecture & API] Direct PEPPOL Access Point Transmission and Status Webhooks**
   Move beyond manual XML file download by integrating an automated PEPPOL Access Point / national gateway connector (e.g., Chorus Pro, SDI, KSeF) that dispatches XML programmatically and tracks Delivered/Accepted/Rejected clearance statuses.

3. **[Workflow & Automation] Credit Note XML Generation and Inbound E-Invoice Parsing**
   Support compliant XML generation for Credit Notes and corrective invoices, and add an inbound XML parser so vendor e-invoices can auto-populate Purchase Invoices with zero manual keying.

4. **[UX & UI] ISO 6523 / EAS Scheme Picker Dropdowns and Human-Readable Preview**
   Replace free-text Electronic Address Scheme and Company ID Scheme inputs with searchable official ISO 6523 / PEPPOL EAS code dropdowns, plus a visual HTML preview of the rendered XML payload.

5. **[Master HRMS Integration] Cross-Border EU Contractor Self-Billing E-Invoice Compliance**
   Reuse the EU XML e-invoicing engine within Master HRMS to produce compliant electronic self-billing invoices and VAT-compliant cross-border statements for European freelance contractors and staffing agencies.
