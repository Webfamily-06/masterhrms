# ZATCA — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | ZATCA |
| **Full Marketplace Title** | ZATCA – Dash SaaS Add-On |
| **SEO Positioning Headline** | ZATCA E-Invoicing Software for Saudi Fatoora Compliance |
| **Slug / Product ID** | `zatca-dash-saas-add-on` (WP ID: `3582`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #75 of 328 |
| **Price** | $89 |
| **Sales & Rating** | 67 sales · 5/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 August 2023 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/zatca-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/zatca-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Zatca |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 520 Words |

---

## 2. Core Add-On Function

The ZATCA Add-On provides Saudi Arabian Fatoora Phase-1 e-invoicing compliance for WorkDo Dash SaaS by automatically encoding mandatory seller and tax metadata into ZATCA-standard TLV QR codes embedded across invoice views, printouts, PDF downloads, and payment pages. It ensures Saudi VAT-registered businesses can issue instantly scannable, authority-verifiable tax invoices with zero manual barcode handling.

### Primary Roles & Actors
- **Saudi Tax & VAT Compliance Officer**
- **Accounts Receivable Billing Clerk**
- **Company System Administrator**
- **Customer / ZATCA Auditor Using Official Scanner**

### Key Functional Capabilities
- Automatic ZATCA Phase-1 compliant Base64 TLV QR code generation on every generated customer invoice
- Mandatory five-field payload encoding covering Seller Name, Seller VAT Registration Number, Invoice Issuance Timestamp, Invoice Total (with VAT), and VAT Tax Amount
- Zero-touch company configuration driven through System Settings -> Company Settings Tax Number toggle (VAT Number / GST Number)
- Ubiquitous QR rendering across Invoice Detail Pages, print templates, downloaded PDFs, and customer Invoice Pay views
- Instant scan compatibility with the official Saudi ZATCA QR Code Scanner app and smart verification/payment form display

### Cross-Module Ecosystem Touchpoints
`Invoice`

---

## 3. High-Level Add-On Flow

Compliance setup takes place entirely inside System Settings -> Company Settings: after activating the ZATCA Add-On, administrators enable the Tax Number toggle and enter the company's valid Saudi VAT Number (ensuring Seller Name is accurate in the company profile). From that point onward, every time a billing clerk creates or opens an invoice, the ZATCA module automatically encodes the Seller Name, VAT Registration Number, creation timestamp, invoice grand total, and VAT amount into a ZATCA Phase-1 compliant QR code. The QR code renders automatically on the Invoice Detail Page, Invoice Pay portal, printed layouts, and PDF downloads, allowing customers or auditors to scan and validate invoice authenticity using the official ZATCA QR Code Scanner application.

```mermaid
flowchart TD
  A["Install and Activate ZATCA Add-On"] --> B["Open System Settings and Company Settings"]
  B --> C["Enable Tax Number Toggle and Enter VAT Number"]
  C --> D["Create or Issue Sales Invoice with VAT"]
  D --> E["Auto-Encode 5 Mandatory ZATCA TLV Fields"]
  E --> F["Embed QR Code on Invoice Detail, PDF and Pay View"]
  F --> G["Customer or Auditor Scans with Official ZATCA App"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Tax Configuration Activation | Admin enables Tax Number toggle in Company Settings and enters Seller VAT Number | Persists VAT registration identifier linked to Seller Name for QR code TLV payload assembly | Activates automated ZATCA QR rendering across all tenant invoices |
| Invoice QR Code Generation | User creates, views, prints, or downloads a Sales Invoice | Extracts Seller Name, VAT Number, ISO timestamp, invoice total, and VAT total and encodes them into ZATCA Phase-1 TLV Base64 QR format | Displays the scannable QR code directly on the Invoice Detail Page, PDF export, and Invoice Pay screen |
| Smart Verification & Pay View | Recipient scans the QR code or opens the invoice payment page | Exposes invoice reference, seller address, seller VAT number, tax type, issuance date/time, subtotal, VAT, and total | Validates cleanly in the official ZATCA QR Code Scanner app and presents structured verification details on the payment view |
| Phase-1 Scope Boundary | Tenant evaluates compliance for Saudi B2B/B2C Fatoora Phase-2 waves | System operates strictly in offline QR Phase-1 mode without Fatoora portal clearance APIs | Produces Phase-1 QR invoices only, noting explicit Phase-1 limitation in module documentation |


---

## 5. Changelog & Version History

- **Published:** 17 August 2023 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.5` | May 13th 2026 | Updated | Add-on : ZATCA Updated |
| `v2.2` | August 18th 2023 | Added | Add-on : Zatca Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Full ZATCA Phase-2 (Integration Phase) UBL 2.1 XML, CSID & Clearance API**
   Critical regulatory gap: upgrade beyond Phase-1 QR-only generation to implement ZATCA Phase-2 requirements including UBL 2.1 XML signing with ECDSA cryptographic stamps, PIH invoice hash chains, CSID onboarding, real-time B2B Clearance API, and 24-hour B2C Reporting API.

2. **[Security & Compliance] Strict 15-Digit Saudi VAT Validation and Bilingual Arabic/English Invoices**
   Validate that Seller and Buyer VAT numbers match Saudi Arabia's 15-digit 3xxxxxxxxxxxxx3 format (preventing invalid QR codes caused by typos or accidental GST selection) and render mandatory Arabic + English bilingual invoice fields.

3. **[Workflow & Automation] Simplified Credit/Debit Note QR & Sequential Immutable Archiving**
   Extend ZATCA QR and XML signing coverage to Credit Notes, Debit Notes, POS receipts, and Retainer invoices, locking issued tax invoices against post-issue deletion or silent amount edits per Saudi tax law.

4. **[UX & UI] Built-In TLV QR Diagnostics Preview and Compliance Status Badge**
   Add a built-in ZATCA Compliance Panel on the settings and invoice pages that decodes and previews all TLV tags (Tags 1–9), flags missing mandatory fields before issue, and displays Phase-2 submission status badges.

5. **[Master HRMS Integration] Saudi Localization Suite Alignment (GOSI, Mudad, and ZATCA Billing)**
   Bundle ZATCA Phase-2 e-invoicing with Master HRMS Saudi statutory modules (GOSI, WPS/Mudad payroll files, Iqama expiry tracking) so KSA staffing and contracting enterprises operate under a unified GCC compliance control plane.
