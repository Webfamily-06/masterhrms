# PayFort — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PayFort |
| **Full Marketplace Title** | PayFort – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayFort Payment Gateway Integration for UAE and Egypt |
| **Slug / Product ID** | `payfort-dash-saas-add-on` (WP ID: `20423`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #300 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/payfort-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payfort-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayFort |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 774 Words |

---

## 2. Core Add-On Function

PayFort (Amazon Payment Services / APS) brings enterprise MENA payment acquiring into WorkDo Dash SaaS, targeting merchants across the UAE, Saudi Arabia, Egypt, Jordan, Lebanon, and Qatar. Priced at $29, it equips Super Admins to collect one-time platform plan purchases and Companies to process credit and debit card transactions across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. Built on Amazon's regional security, tokenization, and regulatory compliance backbone, PayFort addresses high-trust Middle Eastern digital commerce.

### Primary Roles & Actors
- **Super Admin (MENA SaaS Platform Operator)**
- **Company Merchant Administrator (UAE / KSA / Egypt / Levant)**
- **MENA Cardholder (Visa / Mastercard / Local Debit Payer)**
- **Compliance & Treasury Operations Manager**

### Key Functional Capabilities
- Mode-aware configuration supporting Sandbox (`testfort.payfort.com`) vs Live (`fort.payfort.com`), Merchant Identifier, SHA Type (e.g., SHA-256), and SHA Request Phrase
- Amazon Payment Services tokenization and encryption meeting regional Middle Eastern financial regulations
- Real-time credit and debit card processing with automated payment status updates back into Dash SaaS
- Super Admin one-time SaaS plan activation isolated from Company operational billing (under Settings -> System Settings -> PayFort Settings)
- Cross-module payment collection spanning Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the PayFort Add-On, log into the Amazon Payment Services Sandbox (`testfort.payfort.com`) or Live (`fort.payfort.com`) portal to obtain merchant security credentials, and configure PayFort Mode, Merchant Identifier, SHA Type, and SHA Request Phrase under Super Admin Settings -> PayFort Settings or Company Login -> Settings -> System Settings -> PayFort Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs the sorted request parameters with the configured SHA algorithm and Request Phrase and redirects/submits to APS checkout. After card/3DS authentication, APS posts back a signed response; Dash SaaS verifies transaction completion, updates the payment ledger, and fulfills the order.

```mermaid
flowchart TD
  A["Activate PayFort and Save Mode, Merchant ID, SHA Type, and Phrase"] --> B["Sort Payload Params and Compute SHA-256 Signature"]
  B --> C["Redirect Payer to Amazon Payment Services Checkout"]
  C --> D["Cardholder Completes Card and 3DS Verification"]
  D --> E["Receive Signed APS Response Callback"]
  E --> F{"Response Signature Valid and Status 14?"}
  F -->|"Purchase Success"| G["Mark Plan, Booking, LMS, or Gift Card Paid"]
  F -->|"Declined or Invalid Sig"| H["Reject Update and Display Payment Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PayFort Security Setup | Admin selects Sandbox/Live mode, SHA Type (SHA-256), and enters Merchant Identifier and SHA Request Phrase | Stores mode-scoped APS credentials and selects testfort.payfort.com or fort.payfort.com endpoint | Confirms settings save and activates PayFort gateway in checkout selectors |
| SHA-Signed Request Generation | Customer clicks Pay via PayFort on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Sorts APS parameters alphabetically, wraps with SHA Request Phrase, computes SHA-256 digest, and converts amount to ISO minor units | Submits signed form to Amazon Payment Services checkout interface |
| APS Response Validation | APS returns authorization result after customer completes card and 3DS authentication | Checks APS status code (`14` = Purchase Success), reconciles `fort_id` and `merchant_reference`, and records settlement | Marks transaction Paid in real time, confirms booking/course, or upgrades tenant plan |
| Signature Mismatch or Card Decline | SHA phrase mismatches APS console settings or issuing bank declines 3DS transaction | Receives APS error code (`00008` Signature Mismatch or bank decline) without mutating order status | Displays failure banner prompting customer retry or admin SHA configuration audit |


---

## 5. Changelog & Version History

- **Published:** 19 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : PayFort Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : PayFort Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Mandatory Access Code and Separate SHA Response Phrase Verification**
   Amazon Payment Services requires an `Access Code` on every request and uses an independent `SHA Response Phrase` to sign inbound feedback webhooks. Add both fields to PayFort Settings and reject any callback whose recomputed SHA-256/SHA-512 response signature does not match.

2. **[Architecture & API] Add MENA Currencies with 3-Decimal Minor-Unit Precision (JOD/KWD/BHD/OMR)**
   Expand the supported currency registry with `AED`, `SAR`, `EGP`, `QAR`, `JOD`, `KWD`, `BHD`, and `OMR`. Crucially, multiply 3-decimal Gulf/Levant currencies (`JOD`, `KWD`, `BHD`, `OMR`) by 1000 instead of 100 per APS specs to prevent 10x undercharging.

3. **[UX & UI] Enable MADA (KSA), Meeza (Egypt), Apple Pay & Arabic RTL Checkout Locale**
   Pass `language=ar` dynamically when a Dash SaaS user's locale is Arabic, and enable regional APS payment options including Saudi MADA debit, Egyptian Meeza, and Apple Pay to dramatically lift MENA conversion rates.

4. **[Workflow & Automation] Implement APS CHECK_STATUS Polling and In-App REFUND/VOID Commands**
   Add server-side `CHECK_STATUS` reconciliation for dropped 3DS redirects and expose APS `REFUND` and `VOID_AUTHORIZATION` commands directly inside Dash SaaS booking and spa order management.

5. **[Master HRMS Integration] GCC/MENA Regional HRIS Billing & Bilingual Arabic/English ZATCA-Ready Receipts**
   Integrate Amazon Payment Services into Master HRMS for UAE, Saudi, and Egyptian legal entities to bill SaaS plans and training fees in AED/SAR/EGP while issuing bilingual Arabic/English receipts aligned with ZATCA/FTA e-invoicing standards.
