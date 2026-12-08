# SSLCommerz — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/sslcommerz-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** SSLCommerz – Dash SaaS Add-On
- **Headline (H1):** SSLCommerz Payment Gateway Integration for BDT Payments
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 2 | **Rating:** 4/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=SSLCommerz
- **Add-On Documentation Link:** https://workdo.io/documents/sslcommerz-detailed-documentation/

### Product Summary
Supported Countries : Bangladesh, United States, Europe, and India

Supported Currencies : BDT, USD, EUR, INR

SSLCommerz is a powerful and versatile payment gateway trusted by businesses across Bangladesh and beyond, offering a reliable way to collect online payments through multiple channels. Beyond just processing transactions, SSLCommerz also gives businesses access to detailed transaction tracking and reporting tools, enabling real-time payment monitoring, complete payment histories, and comprehensive financial reports directly from the dashboard. This level of visibility helps both Superadmin and Company users maintain accurate records, identify payment issues promptly, and ensure complete financial transparency across the platform.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for SSLCommerz Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the SSLCommerz payment gateway. By entering your store credentials, your system gains the ability to process payments, manage transaction data, and handle all financial operations reliably. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `sslcommerz-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is designed for managing platform plan purchases. It allows customers to securely complete a one-time payment to activate or upgrade their chosen subscription plan. Every transaction is processed through SSLCommerz and reflected in real time for accurate and transparent financial tracking.

**Section Visuals:** `sslcommerz-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash3.webp))

### 2.3 Payment Management

On the Company side, SSLCommerz enables businesses to efficiently handle payments for a wide range of customer-facing services. From bookings and appointments to beauty and spa services, course purchases (LMS), hotel or room reservations, and other similar services, companies can rely on SSLCommerz’s secure and reliable gateway to keep operations running smoothly. All transactions are automatically recorded and updated in real time, giving businesses complete visibility and control over their financial activity.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `sslcommerz-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product screenshots and 2 documentation visuals show a clean two-input configuration form (`Store ID` and `Secret Key`) located under Settings -> System Settings -> SSLCommerz Settings on the Company side, paired with SSLCommerz's familiar tabbed card/mobile-banking/net-banking hosted checkout. A key UI oversight stands out: while Step 1 explicitly documents creating both Live and Sandbox accounts, Step 4 (`Enter Required Details`) omits an explicit `Sandbox / Live Mode` dropdown needed to switch between `sandbox.sslcommerz.com` and `securepay.sslcommerz.com`.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `sslcommerz-dash-banner.webp` | SSLCommerz | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash-banner.webp) |
| 2 | `feature` | `sslcommerz-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash1.webp) |
| 3 | `feature` | `sslcommerz-dash2.webp` | API Key Settings Page for SSLCommerz Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash2.webp) |
| 4 | `feature` | `sslcommerz-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash3.webp) |
| 5 | `feature` | `sslcommerz-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sslcommerz-dash/sslcommerz-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| SSLCommerz Store Configuration | Admin inputs Store ID and Secret Key in SSLCommerz Settings and clicks Save | Persists store credentials under the active Super Admin or Company tenant and activates SSLCommerz gateway | Displays saved confirmation and surfaces SSLCommerz tab across enabled module checkouts |
| Hosted Gateway Session Creation | Customer clicks Pay via SSLCommerz on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Sends `store_id`, `store_passwd`, unique `tran_id`, `total_amount`, `currency`, and callback URLs to `/gwprocess/v4/api.php` | Receives `GatewayPageURL` and redirects customer to SSLCommerz multi-channel bank/MFS/card checkout |
| IPN & Order Validation API Check | Customer completes bKash, Nagad, or card payment and SSLCommerz sends `val_id` to `ipn_url`/`success_url` | Calls `/validator/api/validationserverAPI.php` verifying `status === 'VALID'`, matching `tran_id`, exact `amount`/`currency`, and `risk_level === '0'` | Records `bank_tran_id` and `card_type`, updates Dash SaaS status to Paid, and fulfills booking or plan |
| Risk Flag, Cancellation, or Failed Auth | SSLCommerz returns `risk_level === '1'` (suspected fraud), `FAILED`, or `CANCELLED` callback | Blocks automatic plan/booking activation and logs SSLCommerz `error` and `risk_title` for compliance review | Redirects payer back to Dash SaaS with clear decline banner and retry option |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Anwar Shah** (2025-10-27) : The thoughtful design makes even complex tasks feel simple and manageable
- **Anwar Shah** (2025-10-27) : The thoughtful design makes even complex tasks feel simple and manageable


---

## 6. Related Add-Ons Featured on Page

- **Sign-In with GitHub** (`sign-in-with-github-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-github-dash-saas-add-on/)
- **BitPay** (`bitpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/bitpay-dash-saas-add-on/)
- **Warranty** (`warranty-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/warranty-dash-saas-add-on/)
- **Queue Management** (`queue-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/queue-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Missing Sandbox vs Live Mode Toggle & EMI Option Controls (`Architecture & API`)
Step 1 instructs admins to obtain Sandbox and Live Store IDs, yet Step 4 omits a Mode toggle. Add an explicit `Sandbox (sandbox.sslcommerz.com)` vs `Live (securepay.sslcommerz.com)` selector plus optional Bangladeshi bank EMI (`emi_option=1`) controls for high-value LMS courses and annual plans.

### 2. Enforce Mandatory Server-Side Validation API, verify_sign & risk_level Guard (`Security & Compliance`)
Never mark an order Paid solely on browser `success_url` POSTs. Verify SSLCommerz `verify_sign` MD5 checksum on asynchronous `ipn_url`, invoke `validationserverAPI.php` with `val_id`, assert `amount`/`currency`/`tran_id` equality, and quarantine any `risk_level == 1` payment for manual approval.

### 3. Integrate SSLCommerz Refund API (bank_tran_id) & Stuck MFS Status Query (`Workflow & Automation`)
Store `bank_tran_id` on every paid order so Dash SaaS can trigger automated full/partial refunds via SSLCommerz's `merchantTransIDvalidationAPI.php?refund_amount=...` when bookings or spa gift cards are cancelled, and poll stuck bKash/Nagad sessions automatically.

### 4. Surface Local Card/MFS Channel Pre-Selection & BDT Conversion Clarity (`UX & UI`)
Allow passing `multi_card_name` hints (bKash, Nagad, Visa, MasterCard, AMEX) directly from checkout tabs and show clear BDT/USD currency badges along with a 'Test SSLCommerz Store Credentials' button in settings.

### 5. Regulated Bangladeshi Enterprise HRIS Billing & VAT/Mushak Ledger Compliance (`Master HRMS Integration`)
Integrate SSLCommerz into Master HRMS for licensed Bangladeshi enterprises to collect BDT/USD HRIS subscriptions and corporate training fees across all major local banks and MFS wallets while posting audit-ready VAT/Mushak journal entries.
