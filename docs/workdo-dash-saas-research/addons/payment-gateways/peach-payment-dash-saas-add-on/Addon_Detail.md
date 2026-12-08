# Peach Payment — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/peach-payment-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Peach Payment – Dash SaaS Add-On
- **Headline (H1):** Peach Payments Gateway Integration for Recurring Billing
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PeachPayment
- **Add-On Documentation Link:** https://workdo.io/documents/peach-payment-integration-in-dash-saas/

### Product Summary
Supported Countries : South Africa, United States, United Kingdom, Australia, Canada, Mauritius, Kenya, and More

Supported Currencies : ZAR, USD, EUR, GBP, AUD, CAD, MUR, KES, and More

Peach Payments is a comprehensive and internationally capable payment gateway designed to serve businesses across South Africa and a growing list of global markets. It supports an extensive range of payment methods, including credit and debit cards, instant EFT, digital wallets, and Buy Now Pay Later options, making it suitable for diverse customer bases. With its robust fraud protection, fast settlement times, and a smooth checkout experience, Peach Payments gives businesses everything they need to manage transactions securely and efficiently at scale.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Peach Payments Integration

The API Key Settings Page allows you to establish a secure and stable connection between your platform and the Peach Payments gateway. By entering your merchant credentials here, your system can interact directly with Peach Payments services to process transactions, verify payments, and manage financial operations with consistency. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `peach-payment-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, allowing customers to purchase platform plans through a secure and hassle-free one-time payment. All transactions are processed reliably through Peach Payments and monitored in real time, ensuring complete transparency and accurate records at every step.

**Section Visuals:** `peach-payment-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for a wide range of business services and customer transactions, including bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through Peach Payments using multiple supported methods such as cards, digital wallets, and instant EFT, all processed securely with real-time tracking and full financial visibility.

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `peach-payment-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product screenshots and 2 guide visuals, Peach Payments displays a compact three-field form (`Peach Payment Entity ID`, `Username`, `Password`) under both Super Admin and Company Settings, paired with Peach's mobile-responsive checkout flow. Audit flags two notable modernization gaps: the settings screen has no Sandbox vs Live mode toggle and relies on legacy CopyandPay `Username`/`Password` authentication rather than Peach Payments Checkout v2's OAuth2 `clientId`/`clientSecret`/`merchantId` + Bearer token architecture, nor does it expose card-registration tokenization despite the SEO headline emphasizing Recurring Billing.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `peach-payment-dash-banner.webp` | Peach Payment | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash-banner.webp) |
| 2 | `feature` | `peach-payment-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash1.webp) |
| 3 | `feature` | `peach-payment-dash2.webp` | API Key Settings Page for Peach Payments Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash2.webp) |
| 4 | `feature` | `peach-payment-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash3.webp) |
| 5 | `feature` | `peach-payment-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/peach-payment-dash/peach-payment-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Peach Gateway Credential Save | Admin enters Peach Payment Entity ID, Username, and Password and clicks Save | Stores tenant-isolated Peach credentials and enables Peach Payments across eligible modules | Displays saved confirmation and surfaces Peach Payments tab at checkout |
| Checkout Session Creation | Customer clicks Pay via Peach Payments on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls Peach Payments API with `entityId`, amount, currency (`ZAR`/`KES`/`MUR`/`USD`), and merchantTransactionId | Opens Peach Payments customizable mobile checkout supporting Visa, Mastercard, AMEX, Instant EFT, Apple Pay, and Google Pay |
| Result Code Verification & Fulfillment | Customer completes 3DS challenge or Instant EFT and returns to shopperResultUrl | Backend queries Peach status endpoint and evaluates result code against official Peach success regex (`^(000\.000\.\|000\.100\.1)`) | Marks order Paid in real time, stores Peach payment ID, and activates subscription or booking |
| 3DS Failure or Hard Decline | Issuing bank fails 3D Secure check or fraud engine returns reject result code | Records Peach result code and description without unlocking service or plan | Displays clean error banner allowing customer to switch from card to Instant EFT or retry |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Elena Rossi** (2025-09-16) : Easy to install and works perfectly
- **Elena Rossi** (2025-09-16) : Easy to install and works perfectly


---

## 6. Related Add-Ons Featured on Page

- **Suggestion Box** (`suggestion-box-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/suggestion-box-dash-saas-add-on/)
- **BitPay** (`bitpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/bitpay-dash-saas-add-on/)
- **SWOT Analysis Model** (`swot-analysis-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/swot-analysis-model-dash-saas-add-on/)
- **Fleet** (`fleet-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/fleet-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Upgrade to Peach Payments Checkout v2 OAuth2 & Add Sandbox/Live Toggle (`Architecture & API`)
Support Peach Payments Checkout v2 (`clientId`, `clientSecret`, `merchantId`, `entityId`) alongside an explicit Sandbox (`testsecure.peachpayments.com`) vs Live (`secure.peachpayments.com`) toggle and per-currency Entity ID routing (`ZAR` vs `KES` vs `MUR`).

### 2. Activate Peach Card Tokenization (createRegistration) for True Recurring Billing (`Workflow & Automation`)
Fulfill the gateway's recurring billing positioning by enabling Peach registration tokens (`createRegistration=true`) and scheduled server-to-server MIT recurring debits for Super Admin SaaS plans and recurring retainers.

### 3. Enforce Official Peach Result-Code Regex & HMAC-SHA256 Webhook Validation (`Security & Compliance`)
Classify every payment response strictly using Peach Payments' canonical result-code regular expressions (separating immediate success, 3DS pending, manual review, and hard declines) and verify HMAC-SHA256 signatures on Peach webhooks.

### 4. Expose In-App Refund/Reversal API & Wallet Payment Method Controls (`UX & UI`)
Wire Peach Refund/Reversal calls directly into Dash SaaS Beauty Spa and Booking cancellation modals and let admins toggle Instant EFT, Apple Pay, Samsung Pay, and Google Pay individually in Peach Settings.

### 5. Multi-Country African HRIS Recurring Billing (ZA/MU/KE) & Treasury Sync (`Master HRMS Integration`)
Integrate Peach Payments into Master HRMS for regional employers spanning South Africa, Mauritius, and Kenya to automate recurring HRIS subscription charges in ZAR/MUR/KES and reconcile 1-3 day bank payouts into multi-entity accounting.
