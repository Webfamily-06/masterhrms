# ZATCA — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/zatca-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** ZATCA – Dash SaaS Add-On
- **Headline (H1):** ZATCA E-Invoicing Software for Saudi Fatoora Compliance
- **Category:** Finance | **Price:** $89 | **Sales:** 67 | **Rating:** 5/5 (6 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Zatca
- **Add-On Documentation Link:** https://workdo.io/documents/zatca-integration-in-dash-saas/

### Product Summary
The ZATCA Add-On enables seamless compliance with Saudi Arabia’s e-invoicing regulations by automatically embedding ZATCA-compliant QR codes into all generated invoices. Once activated, the system ensures every invoice includes key legal information such as seller name, VAT number, invoice total, tax amount, and timestamp formatted as per ZATCA standards. QR codes are instantly applied across invoice print templates, downloads, and payment views without manual setup.

> [!IMPORTANT]
> Note: The ZATCA Add-On included is for ZATCA Phase-1 compliance only.

---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Verify Invoice Instantly with ZATCA QR Code

With the ZATCA Add-On enabled, scanning the invoice's QR code opens a smart verification and payment form. This form clearly displays key details like Invoice Reference Number, Seller Address, Seller VAT Number, Tax Type, Date and Time Issuance, Sub Total, and the ZATCA QR Code itself. It offers a secure and transparent way for clients or auditors to verify invoice authenticity and proceed with payment instantly. The process ensures full compliance with Saudi Arabia’s e-invoicing ZATCA standards while improving user experience.

**Section Visuals:** `zatca-dash-gif.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash-gif.webp))

### 2.2 ZATCA QR Code Integration

Ensure compliance with Saudi Arabia’s e-invoicing regulations by automatically generating ZATCA-compliant QR codes on every invoice. The system captures and embeds all required details, including seller name, VAT number, invoice date, total amount, and tax amount. QR codes are generated instantly as invoices are created, eliminating manual steps. This integration guarantees alignment with ZATCA guidelines, helping businesses avoid penalties and meet regulatory standards. It provides a hassle-free, secure solution for maintaining tax compliance within the Add-On.

**Section Visuals:** `zatca-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash2.webp))

### 2.3 ZATCA QR Code on Invoice Pay

When the ZATCA Add-On is enabled, a fully compliant QR code is automatically displayed on the invoice view page. This QR code contains all mandatory information, including the seller's name, VAT number, timestamp, total invoice amount, and VAT amount. It ensures full compliance with Saudi Arabia’s ZATCA e-invoicing regulations at the point of payment. The QR code appears in real time, enhancing transparency and legal accuracy. This feature helps businesses maintain regulatory standards while offering clients a secure and verified payment experience.

**Section Visuals:** `zatca-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash3.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product screenshots and 2 documentation images, ZATCA is a zero-menu embedded compliance layer: configuration surfaces simply as a Tax Number toggle and VAT/GST field in Company Settings, while its primary visual artifact is the embedded QR code block automatically injected into invoice headers, PDF templates, and customer payment views.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `zatca-dash-banner.webp` | ZATCA | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash-banner.webp) |
| 2 | `feature` | `zatca-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash1.webp) |
| 3 | `feature` | `zatca-dash-gif.webp` | Verify Invoice Instantly with ZATCA QR Code | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash-gif.webp) |
| 4 | `feature` | `zatca-dash2.webp` | ZATCA QR Code Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash2.webp) |
| 5 | `feature` | `zatca-dash3.webp` | ZATCA QR Code on Invoice Pay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/zatca-dash/zatca-dash3.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Tax Configuration Activation | Admin enables Tax Number toggle in Company Settings and enters Seller VAT Number | Persists VAT registration identifier linked to Seller Name for QR code TLV payload assembly | Activates automated ZATCA QR rendering across all tenant invoices |
| Invoice QR Code Generation | User creates, views, prints, or downloads a Sales Invoice | Extracts Seller Name, VAT Number, ISO timestamp, invoice total, and VAT total and encodes them into ZATCA Phase-1 TLV Base64 QR format | Displays the scannable QR code directly on the Invoice Detail Page, PDF export, and Invoice Pay screen |
| Smart Verification & Pay View | Recipient scans the QR code or opens the invoice payment page | Exposes invoice reference, seller address, seller VAT number, tax type, issuance date/time, subtotal, VAT, and total | Validates cleanly in the official ZATCA QR Code Scanner app and presents structured verification details on the payment view |
| Phase-1 Scope Boundary | Tenant evaluates compliance for Saudi B2B/B2C Fatoora Phase-2 waves | System operates strictly in offline QR Phase-1 mode without Fatoora portal clearance APIs | Produces Phase-1 QR invoices only, noting explicit Phase-1 limitation in module documentation |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (12 extracted of 6)
- **skybook1** (2026-04-04) : _Rating only_
- **skybook1** (2026-04-04) : _Rating only_
- **Reema Al-Hassan** (2025-01-09) : Documentation is clear and step by step
- **Reema Al-Hassan** (2025-01-09) : Documentation is clear and step by step
- **Martin Kovács** (2024-11-04) : Support replies immediately
- **Martin Kovács** (2024-11-04) : Support replies immediately
- **soodoco** (2024-03-07) : Great Code & outstanding Support !!!
- **soodoco** (2024-03-07) : Great Code & outstanding Support !!!
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Form Builder** (`form-builder-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/form-builder-dash-saas-add-on/)
- **Laundry Management** (`laundry-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/laundry-management-dash-saas-add-on/)
- **Paynow** (`paynow-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/paynow-dash-saas-add-on/)
- **influencer-marketing** (`influencer-marketing-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/influencer-marketing-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Full ZATCA Phase-2 (Integration Phase) UBL 2.1 XML, CSID & Clearance API (`Security & Compliance`)
Critical regulatory gap: upgrade beyond Phase-1 QR-only generation to implement ZATCA Phase-2 requirements including UBL 2.1 XML signing with ECDSA cryptographic stamps, PIH invoice hash chains, CSID onboarding, real-time B2B Clearance API, and 24-hour B2C Reporting API.

### 2. Strict 15-Digit Saudi VAT Validation and Bilingual Arabic/English Invoices (`Security & Compliance`)
Validate that Seller and Buyer VAT numbers match Saudi Arabia's 15-digit 3xxxxxxxxxxxxx3 format (preventing invalid QR codes caused by typos or accidental GST selection) and render mandatory Arabic + English bilingual invoice fields.

### 3. Simplified Credit/Debit Note QR & Sequential Immutable Archiving (`Workflow & Automation`)
Extend ZATCA QR and XML signing coverage to Credit Notes, Debit Notes, POS receipts, and Retainer invoices, locking issued tax invoices against post-issue deletion or silent amount edits per Saudi tax law.

### 4. Built-In TLV QR Diagnostics Preview and Compliance Status Badge (`UX & UI`)
Add a built-in ZATCA Compliance Panel on the settings and invoice pages that decodes and previews all TLV tags (Tags 1–9), flags missing mandatory fields before issue, and displays Phase-2 submission status badges.

### 5. Saudi Localization Suite Alignment (GOSI, Mudad, and ZATCA Billing) (`Master HRMS Integration`)
Bundle ZATCA Phase-2 e-invoicing with Master HRMS Saudi statutory modules (GOSI, WPS/Mudad payroll files, Iqama expiry tracking) so KSA staffing and contracting enterprises operate under a unified GCC compliance control plane.
