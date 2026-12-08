# ZATCA — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zatca-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | ZATCA – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to generate ZATCA-compliant invoices and manage tax compliance. |
| **Official Guide URL** | https://workdo.io/documents/zatca-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Zatca |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 520 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Invoice |
| **Detected UI Actions** | View |

---

## 2. End-to-End Functional Flow Explanation

Compliance setup takes place entirely inside System Settings -> Company Settings: after activating the ZATCA Add-On, administrators enable the Tax Number toggle and enter the company's valid Saudi VAT Number (ensuring Seller Name is accurate in the company profile). From that point onward, every time a billing clerk creates or opens an invoice, the ZATCA module automatically encodes the Seller Name, VAT Registration Number, creation timestamp, invoice grand total, and VAT amount into a ZATCA Phase-1 compliant QR code. The QR code renders automatically on the Invoice Detail Page, Invoice Pay portal, printed layouts, and PDF downloads, allowing customers or auditors to scan and validate invoice authenticity using the official ZATCA QR Code Scanner application.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Install and Activate ZATCA Add-On"] --> B["Open System Settings and Company Settings"]
  B --> C["Enable Tax Number Toggle and Enter VAT Number"]
  C --> D["Create or Issue Sales Invoice with VAT"]
  D --> E["Auto-Encode 5 Mandatory ZATCA TLV Fields"]
  E --> F["Embed QR Code on Invoice Detail, PDF and Pay View"]
  F --> G["Customer or Auditor Scans with Official ZATCA App"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Tax Configuration Activation | Admin enables Tax Number toggle in Company Settings and enters Seller VAT Number | Persists VAT registration identifier linked to Seller Name for QR code TLV payload assembly | Activates automated ZATCA QR rendering across all tenant invoices |
| Invoice QR Code Generation | User creates, views, prints, or downloads a Sales Invoice | Extracts Seller Name, VAT Number, ISO timestamp, invoice total, and VAT total and encodes them into ZATCA Phase-1 TLV Base64 QR format | Displays the scannable QR code directly on the Invoice Detail Page, PDF export, and Invoice Pay screen |
| Smart Verification & Pay View | Recipient scans the QR code or opens the invoice payment page | Exposes invoice reference, seller address, seller VAT number, tax type, issuance date/time, subtotal, VAT, and total | Validates cleanly in the official ZATCA QR Code Scanner app and presents structured verification details on the payment view |
| Phase-1 Scope Boundary | Tenant evaluates compliance for Saudi B2B/B2C Fatoora Phase-2 waves | System operates strictly in offline QR Phase-1 mode without Fatoora portal clearance APIs | Produces Phase-1 QR invoices only, noting explicit Phase-1 limitation in module documentation |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The ZATCA Add-On is a compliance tool designed for businesses operating in Saudi Arabia to meet the e-invoicing regulations set by ZATCA (Zakat, Tax and Customs Authority). This Add-On automatically generates QR codes on invoices according to ZATCA standards, ensuring that all VAT-registered businesses comply with legal invoicing requirements. The system integrates seamlessly with your existing invoice module to provide automatic QR code generation containing essential invoice information, including seller details, VAT registration number, invoice timestamp, total amount, and VAT amount.

### How to Install the Add-On?

To Set Up the Zatca Add-On, you can follow this link: Setup Add-On.

### How to Use The ZATCA Add-On?


#### ZATCA Configuration

- After purchasing the ZATCA Add-On, navigate to the System Settings from your dashboard. Once you are in the System Settings area, ensure the Add-On is properly activated and ready for configuration.
- To set up your company’s VAT information, go to System Settings and then access Company Settings. In the Company Settings section, enable the Tax Number toggle. Once enabled, two radio button options will appear:
- VAT Number
- GST Number
- Enter your valid Saudi VAT Registration Number in this field. This VAT registration number is required to generate a ZATCA-compliant QR code on all your invoices.
- Once you have saved your VAT number in the company settings, navigate to the Invoice module in your system. On the invoice list page, click the “View” button on any invoice you want to access.
- When you view the invoice, a QR Code will automatically be generated and displayed on the invoice following the official ZATCA standard requirements.

- **UI Screenshot:** `zatca-dash1.webp` — zatca ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zatca-dash/zatca-dash1.webp))

#### QR Code Display Locations

- The ZATCA-compliant QR Code will be visible and accessible within your system. You can see the QR code on the Invoice Detail Page when viewing individual invoice information.

- **UI Screenshot:** `zatca-dash2.webp` — zatca ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zatca-dash/zatca-dash2.webp))

#### QR Code Content

- The automatically generated QR code contains all the required information as specified by ZATCA regulations.
- This includes the Seller’s Name from your company profile, your VAT Registration Number as entered in the system settings, the Invoice Timestamp showing when the invoice was created, the Invoice Total Amount reflecting the complete invoice value, and the VAT Amount calculated based on the invoice items.

#### Verification and Compliance

- When you enter the VAT number correctly in your system settings, the system will automatically generate a valid ZATCA-compliant QR code for all invoices.
- This QR code can only be scanned and verified using the official ZATCA QR Code Scanner application, which is the approved tool provided by the authority for verifying invoice data.
- Once the QR code is verified through the official scanner, it ensures smooth and free ZATCA payment processing, helping your business stay compliant with local tax regulations and avoid any compliance issues.

#### Note

- If the VAT number is entered correctly, the system will automatically generate a valid ZATCA-compliant QR code.
- This QR code can be scanned only using the official ZATCA QR Code Scanner application, which is the approved tool for verifying invoice data.
- Once verified, the QR code ensures smooth and free ZATCA payment processing, helping you stay compliant with local tax regulations.
- The ZATCA Add-On included is for ZATCA Phase 1 compliance only.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation images, ZATCA is a zero-menu embedded compliance layer: configuration surfaces simply as a Tax Number toggle and VAT/GST field in Company Settings, while its primary visual artifact is the embedded QR code block automatically injected into invoice headers, PDF templates, and customer payment views.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | ZATCA Configuration | `zatca-dash1.webp` | zatca | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zatca-dash/zatca-dash1.webp) |
| 2 | QR Code Display Locations | `zatca-dash2.webp` | zatca | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zatca-dash/zatca-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 August 2023 | **Last Update:** 15 June 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.5** (May 13th 2026) [Updated]: Add-on : ZATCA Updated
- **v2.2** (August 18th 2023) [Added]: Add-on : Zatca Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Full ZATCA Phase-2 (Integration Phase) UBL 2.1 XML, CSID & Clearance API

Critical regulatory gap: upgrade beyond Phase-1 QR-only generation to implement ZATCA Phase-2 requirements including UBL 2.1 XML signing with ECDSA cryptographic stamps, PIH invoice hash chains, CSID onboarding, real-time B2B Clearance API, and 24-hour B2C Reporting API.

### 6.2 [Security & Compliance] Strict 15-Digit Saudi VAT Validation and Bilingual Arabic/English Invoices

Validate that Seller and Buyer VAT numbers match Saudi Arabia's 15-digit 3xxxxxxxxxxxxx3 format (preventing invalid QR codes caused by typos or accidental GST selection) and render mandatory Arabic + English bilingual invoice fields.

### 6.3 [Workflow & Automation] Simplified Credit/Debit Note QR & Sequential Immutable Archiving

Extend ZATCA QR and XML signing coverage to Credit Notes, Debit Notes, POS receipts, and Retainer invoices, locking issued tax invoices against post-issue deletion or silent amount edits per Saudi tax law.

### 6.4 [UX & UI] Built-In TLV QR Diagnostics Preview and Compliance Status Badge

Add a built-in ZATCA Compliance Panel on the settings and invoice pages that decodes and previews all TLV tags (Tags 1–9), flags missing mandatory fields before issue, and displays Phase-2 submission status badges.

### 6.5 [Master HRMS Integration] Saudi Localization Suite Alignment (GOSI, Mudad, and ZATCA Billing)

Bundle ZATCA Phase-2 e-invoicing with Master HRMS Saudi statutory modules (GOSI, WPS/Mudad payroll files, Iqama expiry tracking) so KSA staffing and contracting enterprises operate under a unified GCC compliance control plane.
