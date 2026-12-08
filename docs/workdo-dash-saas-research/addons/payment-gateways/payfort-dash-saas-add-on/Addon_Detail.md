# PayFort — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/payfort-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** PayFort – Dash SaaS Add-On
- **Headline (H1):** PayFort Payment Gateway Integration for UAE and Egypt
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 4 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PayFort
- **Add-On Documentation Link:** https://workdo.io/documents/payfort-add-on-integration-in-dash-saas/

### Product Summary
Supported Countries: UAE, Saudi Arabia, Egypt, Jordan, Lebanon, Qatar, and more

Supported Currencies: USD, EUR, GBP, AUD, CAD, BRL, HKD, and more

PayFort is a trusted and feature-rich payment gateway widely used across the Middle East and beyond, offering businesses a powerful and secure way to process online payments. Built on Amazon Payment Services infrastructure, it supports credit and debit card transactions with real-time processing, making it a dependable choice for businesses that prioritize reliability, compliance, and a smooth customer payment experience.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PayFort Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the PayFort payment gateway. By entering your merchant credentials, your system is equipped to process payments, authenticate transactions, and manage all payment-related operations efficiently. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `payfort-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is designed for handling platform plan purchases. It enables customers to securely complete a one-time payment to activate or upgrade their chosen subscription plan. Every transaction is processed through PayFort and reflected in real time for transparent and accurate financial tracking.

**Section Visuals:** `payfort-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash3.webp))

### 2.3 Payment Management

On the Company side, PayFort enables businesses to efficiently collect payments for a range of customer billing needs and financial transactions. From handling bookings, appointments, beauty and spa services, course purchases (LMS), and hotel or room reservations to other similar services, companies can rely on PayFort's secure gateway to handle all transactions seamlessly. Every payment is tracked and updated in real time, giving businesses full visibility and control over their financial operations.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `payfort-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product screenshots and 2 documentation visuals show a four-field PayFort Settings card (PayFort Mode, Merchant Identifier, SHA Type, SHA Request Phrase) placed under System Settings on the Company side. Architectural inspection uncovers two critical omissions: the settings form omits `Access Code` and `SHA Response Phrase` (both mandatory in Amazon Payment Services to authenticate outbound calls and cryptographically verify inbound webhooks), and the Overview currency list (USD, EUR, GBP, AUD, CAD, BRL, HKD) omits core MENA currencies like AED, SAR, EGP, QAR, and JOD despite the SEO focus on UAE and Egypt.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `payfort-dash-banner.webp` | PayFort | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash-banner.webp) |
| 2 | `feature` | `payfort-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash1.webp) |
| 3 | `feature` | `payfort-dash2.webp` | API Key Settings Page for PayFort Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash2.webp) |
| 4 | `feature` | `payfort-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash3.webp) |
| 5 | `feature` | `payfort-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payfort-dash/payfort-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| PayFort Security Setup | Admin selects Sandbox/Live mode, SHA Type (SHA-256), and enters Merchant Identifier and SHA Request Phrase | Stores mode-scoped APS credentials and selects testfort.payfort.com or fort.payfort.com endpoint | Confirms settings save and activates PayFort gateway in checkout selectors |
| SHA-Signed Request Generation | Customer clicks Pay via PayFort on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Sorts APS parameters alphabetically, wraps with SHA Request Phrase, computes SHA-256 digest, and converts amount to ISO minor units | Submits signed form to Amazon Payment Services checkout interface |
| APS Response Validation | APS returns authorization result after customer completes card and 3DS authentication | Checks APS status code (`14` = Purchase Success), reconciles `fort_id` and `merchant_reference`, and records settlement | Marks transaction Paid in real time, confirms booking/course, or upgrades tenant plan |
| Signature Mismatch or Card Decline | SHA phrase mismatches APS console settings or issuing bank declines 3DS transaction | Receives APS error code (`00008` Signature Mismatch or bank decline) without mutating order status | Displays failure banner prompting customer retry or admin SHA configuration audit |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Salwa Hassan** (2025-09-24) : Fast reply and excellent assistance
- **Salwa Hassan** (2025-09-24) : Fast reply and excellent assistance


---

## 6. Related Add-Ons Featured on Page

- **Diet & Nutrition Consultant** (`diet-nutrition-consultant-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/diet-nutrition-consultant-dash-saas-add-on/)
- **Twilio** (`twilio-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/twilio-dash-saas-add-on/)
- **API** (`api-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/api-dash-saas-add-on/)
- **OneDrive** (`onedrive-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/onedrive-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Mandatory Access Code and Separate SHA Response Phrase Verification (`Security & Compliance`)
Amazon Payment Services requires an `Access Code` on every request and uses an independent `SHA Response Phrase` to sign inbound feedback webhooks. Add both fields to PayFort Settings and reject any callback whose recomputed SHA-256/SHA-512 response signature does not match.

### 2. Add MENA Currencies with 3-Decimal Minor-Unit Precision (JOD/KWD/BHD/OMR) (`Architecture & API`)
Expand the supported currency registry with `AED`, `SAR`, `EGP`, `QAR`, `JOD`, `KWD`, `BHD`, and `OMR`. Crucially, multiply 3-decimal Gulf/Levant currencies (`JOD`, `KWD`, `BHD`, `OMR`) by 1000 instead of 100 per APS specs to prevent 10x undercharging.

### 3. Enable MADA (KSA), Meeza (Egypt), Apple Pay & Arabic RTL Checkout Locale (`UX & UI`)
Pass `language=ar` dynamically when a Dash SaaS user's locale is Arabic, and enable regional APS payment options including Saudi MADA debit, Egyptian Meeza, and Apple Pay to dramatically lift MENA conversion rates.

### 4. Implement APS CHECK_STATUS Polling and In-App REFUND/VOID Commands (`Workflow & Automation`)
Add server-side `CHECK_STATUS` reconciliation for dropped 3DS redirects and expose APS `REFUND` and `VOID_AUTHORIZATION` commands directly inside Dash SaaS booking and spa order management.

### 5. GCC/MENA Regional HRIS Billing & Bilingual Arabic/English ZATCA-Ready Receipts (`Master HRMS Integration`)
Integrate Amazon Payment Services into Master HRMS for UAE, Saudi, and Egyptian legal entities to bill SaaS plans and training fees in AED/SAR/EGP while issuing bilingual Arabic/English receipts aligned with ZATCA/FTA e-invoicing standards.
