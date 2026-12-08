# Tap — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/tap-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Tap – Dash SaaS Add-On
- **Headline (H1):** Tap Payments Gateway Integration for Gulf Merchants
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 21 | **Rating:** 4.8/5 (5 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Tap
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-tap/

### Product Summary
Supported Countries : Saudi Arabia, Kuwait, Bahrain, UAE, and Qatar.

Supported Currencies : UAE Dirham (AED)​, Bahraini Dinar (BHD)​, Euro (EUR)​, UK Pound Sterling (GBP)​, Kuwaiti Dinar (KWD)​, Omani Riyal (OMR), Qatari Riyal (QAR), Saudi Riyal (SAR)​, US Dollar (USD)

Tap Payments is a payment gateway and financial technology company based in the Middle East, particularly in the United Arab Emirates (UAE). It provides online payment processing services, enabling businesses to accept payments through various channels, including websites, mobile apps, and other digital platforms.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Tap Integration

The API Key Settings Page allows you to securely connect your platform with the Tap payment gateway. By entering your merchant credentials, your system can communicate directly with Tap to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `tap-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Tap and are tracked in real time.

**Section Visuals:** `tap-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Tap using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `tap-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Represented by 5 product images and 2 documentation screenshots, Tap's configuration panel is minimalist, containing only a single Tap Secret Key field and enable switch under Payment Settings. There is no explicit Test/Live mode switch, Publishable Key field for Tap's Card SDK v2, or Arabic/English checkout language selector.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `tap-dash-banner.webp` | Tap | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash-banner.webp) |
| 2 | `feature` | `tap-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash1.webp) |
| 3 | `feature` | `tap-dash2.webp` | API Key Settings Page for Tap Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash2.webp) |
| 4 | `feature` | `tap-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash3.webp) |
| 5 | `feature` | `tap-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/tap-dash/tap-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Tap Secret Key Setup | Admin enters Tap Secret Key in Settings -> Payment Settings -> Tap Gateway and clicks Save | Persists sk_test_/sk_live_ bearer token for the active Super Admin or Company scope and activates Tap | Saves configuration and lists Tap as an active checkout option for enabled GCC currencies |
| Charge Creation & Redirect | Customer selects Tap on a Plan, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Calls Tap Charges API (/v2/charges) with amount, 3-decimal-aware currency (KWD/BHD/OMR), customer details, and redirect URL | Redirects customer to Tap's secure payment page for 3DS card or regional GCC debit authorization |
| Charge Verification & Fulfillment | Tap redirects back with tap_id after authorization | Queries GET /v2/charges/{tap_id} using Tap Secret Key to verify status === 'CAPTURED' | Marks Dash SaaS transaction Paid, confirms plan upgrade or service booking/Gift Card, and emits receipt |
| Authorization Failure | Customer fails 3DS OTP or Tap returns DECLINED/CANCELLED status | Logs gateway response code and leaves order or retainer unpaid | Displays decline notice prompting customer to retry or pick an alternative payment method |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (10 extracted of 5)
- **Anonymous** (2024-01-10) : _Rating only_
- **Anonymous** (2024-01-10) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **ehwor002** (2024-01-03) : I really like the feature
- **ehwor002** (2024-01-03) : I really like the feature
- **exotech** (2023-12-30) : Fantastic code and beautiful design
- **exotech** (2023-12-30) : Fantastic code and beautiful design
- **marnus46** (2023-12-26) : _Rating only_
- **marnus46** (2023-12-26) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Recurring Invoice/Bill** (`recurring-invoice-bill-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/recurring-invoice-bill-dash-saas-add-on/)
- **Sales Agent** (`sales-agent-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sales-agent-dash-saas-add-on/)
- **Zita SMS** (`zita-sms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/zita-sms-dash-saas-add-on/)
- **Custom Alert** (`custom-alert-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/custom-alert-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce 3-Decimal Currency Precision for KWD, BHD & OMR (`Architecture & API`)
Kuwaiti Dinar (KWD), Bahraini Dinar (BHD), and Omani Riyal (OMR) use 3 decimal places (fils/baisa) unlike 2-decimal SAR/AED/USD; validate and format Tap Charge payloads dynamically by ISO-4217 exponent so Gulf transactions never fail rounding validation.

### 2. Verify Tap Webhook Hashstring Signatures & Separate Test/Live Vaults (`Security & Compliance`)
Implement Tap's post URL webhook listener validating the HMAC-SHA256 hashstring header (id, amount, currency, gateway_reference, payment_reference, status, created) and separate Test (sk_test_) vs. Live (sk_live_) key fields with an explicit mode switch.

### 3. Expose Explicit GCC Local Payment Badges (mada, KNET, BENEFIT, Apple Pay) (`UX & UI`)
Add Tap Publishable Key support for goSell/Card SDK v2 and dynamically surface country-specific rails (KNET in Kuwait, mada/STC Pay in Saudi Arabia, BENEFIT in Bahrain, Apple Pay) plus bilingual Arabic/English checkout.

### 4. Add In-App Tap Refunds API & Split/Marketplace Settlement Support (`Workflow & Automation`)
Expose Tap Refunds API (/v2/refunds) directly inside Dash SaaS Booking and Spa views to automate cancellation refunds, and support Tap Destinations API for multi-branch Gulf franchises.

### 5. Reconcile Multi-Currency GCC Receipts with WPS & Corporate Treasury (`Master HRMS Integration`)
In Master HRMS for Gulf enterprises, feed Tap captured charges with currency-specific fee breakdowns into multi-entity treasury accounts to support cash forecasting ahead of Saudi/UAE WPS payroll runs.
