# Pesapal — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/pesapal-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Pesapal – Dash SaaS Add-On
- **Headline (H1):** Pesapal Payment Gateway Integration for East Africa
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 5 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Pesapal
- **Add-On Documentation Link:** https://workdo.io/documents/pesapal-integration-in-dash-saas/

### Product Summary
Supported Country: Kenya, Malawi, Tanzania, Rwanda, Uganda, Zambia, and South Africa, Zimbabwe

Supported Currency: KES, UGX, TZA and more.

Discover the power of Pesapal payment integration, a seamless gateway that transforms transactions within your platform. Its secure and user-friendly features make payment processing simple and reliable. Businesses can handle payments efficiently while ensuring users have a smooth experience. This integration enhances both operational efficiency and customer satisfaction.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PesaPal Integration

The API Key Settings Page for PesaPal Integration allows you to securely connect your application or website with the PesaPal payment gateway. By configuring your API keys on this page, you enable your platform to interact with PesaPal services, providing seamless payment processing and transaction management. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `pesapal-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash2.webp))

### 2.2 Seamless Plan Payments

PesaPal Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorize plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel&Room Management
- More+

**Section Visuals:** `pesapal-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through Pesapal using globally supported methods such as mobile money services, Visa, Mastercard, and bank transfers. Pesapal supports a diverse selection of payment options, all processed securely with real-time tracking and complete transaction transparency.

**Section Visuals:** `pesapal-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product screenshots and 2 documentation images illustrate a clean three-field Pesapal Settings form (Mode, Consumer Key, Consumer Secret Key) under both Super Admin and Company Settings, paired with Pesapal's regional checkout screen. Review of the guide surfaces three concrete defects: the Overview mistypes Tanzanian Shilling as `TZA` instead of ISO `TZS`, Step 4 carries a copy-paste reference to 'Patnow Gateway', Step 6 mistakenly cites 'various cryptocurrencies', and the settings UI does not expose Pesapal API 3.0's mandatory `IPN ID` (`notification_id`) registration status.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `pesapal-dash-banner.webp` | Pesapal | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash-banner.webp) |
| 2 | `feature` | `pesapal-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash1.webp) |
| 3 | `feature` | `pesapal-dash2.webp` | API Key Settings Page for PesaPal Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash2.webp) |
| 4 | `feature` | `pesapal-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash3.webp) |
| 5 | `feature` | `pesapal-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/pesapal-dash/pesapal-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Pesapal OAuth Configuration | Admin selects Sandbox or Live Mode and saves Consumer Key and Consumer Secret Key | Stores credentials in tenant settings and switches Pesapal base URL between cybqa.pesapal.com and pay.pesapal.com | Confirms settings save and exposes Pesapal as an active checkout option |
| Token Acquisition & Order Submission | Customer chooses Pesapal for a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls `/api/Auth/RequestToken` for JWT bearer token and posts order payload to `/api/Transactions/SubmitOrderRequest` | Returns Pesapal `redirect_url` and `order_tracking_id`, displaying Pesapal Mobile Money/Card checkout frame |
| IPN Callback & Status Verification | Customer approves M-Pesa STK push or card 3DS challenge and Pesapal triggers IPN/callback | Server queries `/api/Transactions/GetTransactionStatus?orderTrackingId=...` to verify payment_status_code | Updates order status to Paid automatically, records confirmation code, and fulfills booking or plan |
| Mobile Money Timeout or Cancellation | M-Pesa prompt expires or customer cancels payment on Pesapal hosted page | Status query returns FAILED or INVALID; order remains unpaid in Dash SaaS | Displays failure banner on redirect and allows customer to re-attempt Mobile Money or switch to card |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Sami Al-Jundi** (2025-09-11) : Very professional service from the team
- **Sami Al-Jundi** (2025-09-11) : Very professional service from the team


---

## 6. Related Add-Ons Featured on Page

- **Diagram** (`diagram-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/diagram-dash-saas-add-on/)
- **Portfolio** (`portfolio-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/portfolio-dash-saas-add-on/)
- **Rotas** (`rotas-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/rotas-dash-saas-add-on/)
- **Whatsender** (`whatsender-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/whatsender-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Automate Pesapal API 3.0 IPN URL Registration (RegisterIPN) & Persist ipn_id (`Architecture & API`)
Pesapal API 3.0 requires a registered `notification_id` (IPN ID) on every `SubmitOrderRequest`. Automatically invoke `POST /api/URLSetup/RegisterIPN` when admins save credentials, store the returned `ipn_id` per tenant, and display its active registration badge in settings.

### 2. Cache 5-Minute JWT Bearer Tokens & Poll Unconfirmed M-Pesa Orders (`Workflow & Automation`)
Cache Pesapal's short-lived OAuth bearer token per tenant to avoid redundant auth calls during checkout spikes, and schedule a background `GetTransactionStatus` sweep for orders still pending after 2 minutes when telecom callbacks lag.

### 3. Fix TZA->TZS Currency Typo, Pre-fill Customer MSISDN & Clean Copy-Paste Text (`UX & UI`)
Correct `TZA` to ISO-4217 `TZS`, map all eight regional currencies (`KES`, `UGX`, `TZS`, `RWF`, `MWK`, `ZMW`, `ZAR`, `USD`), pre-fill the payer's phone number into `billing_address.phone_number` for one-tap M-Pesa prompts, and strip stray Patnow/crypto text.

### 4. Enforce Strict orderTrackingId & MerchantReference Idempotency Verification (`Security & Compliance`)
Validate that the `OrderMerchantReference` and `amount` returned by `GetTransactionStatus` match the exact Dash SaaS invoice/booking and enforce idempotency locks so duplicate Pesapal IPN retries never double-credit plans or gift cards.

### 5. East African HRIS Subscription Billing & M-Pesa Training/Welfare Ledger Sync (`Master HRMS Integration`)
Connect Pesapal 3.0 to Master HRMS so East African HR deployments can collect tenant subscription fees and employee LMS/certification payments via M-Pesa/Airtel Money with automated KES/UGX/TZS accounting reconciliation.
