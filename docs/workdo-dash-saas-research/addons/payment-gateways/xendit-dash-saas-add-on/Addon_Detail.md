# Xendit — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/xendit-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Xendit – Dash SaaS Add-On
- **Headline (H1):** Xendit Payment Gateway Integration for Southeast Asia
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 19 | **Rating:** 4.8/5 (6 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Xendit
- **Add-On Documentation Link:** https://workdo.io/documents/xendit-integration-in-dash-saas/

### Product Summary
Supported Countries : Indonesia​, Philippines​, Vietnam​, Thailand​, Malaysia​

Supported Currencies: Indonesian Rupiah (IDR), Philippine Peso (PHP), United States Dollar (USD)​, Vietnamese Dong (VND)​, Malaysian Ringgit (MYR)​, Thai Baht (THB)​

Xendit is a leading fintech company that has revolutionized the payment landscape, offering a comprehensive set of solutions to facilitate online payments.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Xendit Integration

The API Key Settings Page allows you to securely connect your platform with the Xendit payment gateway. By entering your merchant credentials, your system can communicate directly with Xendit to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `xendit-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Xendit and are tracked in real time.

**Section Visuals:** `xendit-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Xendit using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `xendit-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Supported by 5 product images and 2 documentation screenshots, Xendit Settings lives in the Payment Settings list with two credential fields (Xendit Key and Xendit Token) and an enable toggle. Notably, it lacks an explicit Test/Live environment switch—relying on Xendit's xnd_development_ vs. xnd_production_ key prefixes—and does not expose ASEAN payment channel filtering or virtual account expiry controls.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `xendit-dash-banner.webp` | Xendit | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash-banner.webp) |
| 2 | `feature` | `xendit-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash1.webp) |
| 3 | `feature` | `xendit-dash2.webp` | API Key Settings Page for Xendit Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash2.webp) |
| 4 | `feature` | `xendit-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash3.webp) |
| 5 | `feature` | `xendit-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/xendit-dash/xendit-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Xendit Credential Registration | Admin inputs Xendit Key and Xendit Token in Settings -> Xendit Settings and clicks Save | Stores Xendit secret API key and verification token scoped to Super Admin or Company tenant | Displays configuration saved notice and enables Xendit across configured ASEAN billing modules |
| Xendit Invoice Generation | Customer chooses Xendit on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card checkout | Calls Xendit POST /v2/invoices with external_id, amount, currency (IDR/PHP/THB/MYR/VND/USD), and redirect URLs | Redirects buyer to Xendit Checkout showing localized Virtual Accounts, QRIS/PromptPay, e-wallets, and cards |
| Callback & Status Settlement | Buyer pays via e-wallet or bank virtual account and Xendit sends invoice callback | Validates Xendit x-callback-token against stored Xendit Token and reconciles PAID status with external_id | Marks order/retainer Paid, unlocks subscription plan or confirms booking/Gift Card, and logs receipt |
| Invoice Expiry | Virtual Account or retail outlet payment code expires before customer transfers funds | Receives EXPIRED webhook or timeout without provisioning Dash SaaS entitlements | Updates checkout state to Expired and invites customer to regenerate a fresh payment link |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (12 extracted of 6)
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
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Mercado Pago** (`mercado-pago-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/mercado-pago-dash-saas-add-on/)
- **Ozow** (`ozow-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/ozow-dash-saas-add-on/)
- **blood-bank** (`blood-bank-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/blood-bank-dash-saas-add-on/)
- **CoinPayments** (`coinpayments-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/coinpayments-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce Strict x-callback-token Verification & Separate Test/Live Key Vaults (`Security & Compliance`)
Explicitly enforce constant-time comparison of the HTTP header x-callback-token against the configured Xendit Token on all invoice callbacks, and provide isolated Development vs. Production key fields to prevent test-key leakage.

### 2. Surface Country-Specific ASEAN Rails (QRIS, GCash, OVO, PromptPay, FPX) & Expiry Countdown (`UX & UI`)
Allow Company Admins to configure allowed payment_methods and invoice_duration (e.g., 24h for BCA/Mandiri Virtual Accounts or 7-Eleven PH) and show pending Virtual Account instructions cleanly inside customer invoice portals.

### 3. Support Xendit XenPlatform Sub-Accounts & Split Rules for Multi-Tenant Franchises (`Architecture & API`)
Pass the for-user-id header and split_rule_id for multi-branch spa/hotel tenants on Dash SaaS so customer payments automatically split platform commissions from branch revenue at settlement time.

### 4. Add Xendit Recurring Plans API & Zero-Decimal Currency Safeguards (`Workflow & Automation`)
Integrate Xendit Recurring API for automated SaaS plan renewals via tokenized cards/e-wallets and enforce zero-decimal rounding rules for IDR and VND to prevent API rejection.

### 5. Leverage Xendit Payouts (Disbursements) for ASEAN Multi-Country Payroll (`Master HRMS Integration`)
In Master HRMS, pair inbound Xendit billing with Xendit Payouts API v2 to disburse monthly salaries and reimbursements to Indonesian, Philippine, Thai, Malaysian, and Vietnamese employee bank accounts and e-wallets.
