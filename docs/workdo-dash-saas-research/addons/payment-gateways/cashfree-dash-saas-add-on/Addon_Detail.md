# Cashfree — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/cashfree-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Cashfree – Dash SaaS Add-On
- **Headline (H1):** Cashfree Payment Gateway Integration for Collections
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 15 | **Rating:** 5/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Cashfree
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-cashfree/

### Product Summary
Supported Currencies: INR (Indian Rupee), USD (US Dollar), EUR (Euro), GBP (British Pound), AUD (Australian Dollar), CAD (Canadian Dollar), More+

Supported Countries: India, United States, Eurozone Countries, United Kingdom, Canada, Australia, More+

Integrate CashFree with WorkDo Dash to securely manage one-time and recurring payments with ease. CashFree offers a reliable and scalable payment solution that supports both Super Admin and Company-level transactions using a single API key configuration, ensuring consistency and simplified management across the platform. With CashFree, businesses can deliver a smooth and trusted checkout experience while handling subscriptions, bookings, and service-based payments efficiently.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for CashFree Integration

The API Key Settings Page allows you to securely connect your platform with the CashFree payment gateway. By entering your merchant credentials, your system can communicate directly with CashFree to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `cashfree-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through CashFree and are tracked in real time.

**Section Visuals:** `cashfree-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through CashFree using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `cashfree-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Supported by 5 product images and 2 documentation screenshots, Cashfree's configuration panel clearly exposes Sandbox/Production mode selection, Cashfree App ID, and Cashfree Secret Key with explicit Super Admin vs. Workspace-wise Company Settings guidance. It omits an explicit x-api-version pinning display, webhook signature validation setup, and Cashfree JS Drop-in toggle.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `cashfree-dash-banner.webp` | Cashfree | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash-banner.webp) |
| 2 | `feature` | `cashfree-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash1.webp) |
| 3 | `feature` | `cashfree-dash2.webp` | API Key Settings Page for CashFree Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash2.webp) |
| 4 | `feature` | `cashfree-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash3.webp) |
| 5 | `feature` | `cashfree-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cashfree-dash/cashfree-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Workspace Credential Setup | Super Admin or Company Admin selects Sandbox/Production mode, enters Cashfree App ID and Secret Key, and saves | Stores x-client-id and x-client-secret scoped to global or Company Workspace settings and maps sandbox/prod API URLs | Displays saved confirmation and activates Cashfree across eligible modules in that workspace |
| Payment Link Initialization | Customer clicks Pay with Cashfree on a Plan, Booking, LMS course, or Beauty Spa Gift Card | Calls Cashfree PG API (with x-api-version header) to generate a hosted payment link/session in INR or enabled currency | Redirects buyer to Cashfree hosted payment screen showcasing UPI QR/Intent (PhonePe, Paytm, BHIM), cards, net banking, and Pay Later |
| Server-Side Order Verification | Customer completes UPI/card authorization and returns to Dash SaaS callback URL | Queries Cashfree Get Order / Get Payment Link Status endpoint verifying order_status === 'PAID' and amount equality | Marks order Paid, upgrades tenant plan or confirms booking/Gift Card, and records Cashfree cf_payment_id |
| Abandoned Link or Failed UPI Collect | Customer exits Cashfree hosted page or UPI bank rejects debit | Detects FAILED or ACTIVE/EXPIRED state and blocks entitlement activation | Displays payment unsuccessful message with option to retry payment |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **lepaix** (2024-03-31) : _Rating only_
- **lepaix** (2024-03-31) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Livestorm Meeting** (`livestorm-meeting-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/livestorm-meeting-dash-saas-add-on/)
- **LinePay** (`linepay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/linepay-dash-saas-add-on/)
- **digital-certificate** (`digital-certificate-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/digital-certificate-dash-saas-add-on/)
- **VonageSMS** (`vonage-sms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vonage-sms-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce Cashfree Webhook HMAC-SHA256 Validation (x-webhook-signature + x-webhook-timestamp) (`Security & Compliance`)
Implement Cashfree Payment Gateway webhook handlers verifying base64 HMAC-SHA256 of `timestamp + rawBody` using the Secret Key plus timestamp replay protection so dropped UPI callbacks auto-reconcile securely.

### 2. Pin Modern Cashfree PG API Version & Upgrade to Seamless SDK / Payment Session ID (`Architecture & API`)
Migrate from legacy payment-link redirects to Cashfree PG v2023-08-01+ Orders (`payment_session_id`) with Cashfree JS SDK modal checkout, supporting instant UPI Intent on mobile browsers and structured Refunds API calls.

### 3. Enable Cashfree Subscriptions (UPI AutoPay / eNACH) & Easy Split (`Workflow & Automation`)
Integrate Cashfree Subscriptions API for recurring SaaS tenant plans and Cashfree Easy Split to automatically settle multi-branch spa/hotel commissions to vendor accounts.

### 4. Surface Instant Refunds & UTR Bank Settlement Status in Dash Billing (`UX & UI`)
Display Cashfree's bank_reference (UTR) and instant-refund status directly inside Dash SaaS order details so Indian finance teams resolve customer UPI inquiries in seconds.

### 5. Integrate Cashfree Payouts & Verification Suite for Indian Onboarding & Payroll (`Master HRMS Integration`)
In Master HRMS, pair Cashfree collections with Cashfree Bank Account Verification (penny-drop), PAN/Aadhaar KYC checks during employee onboarding, and Cashfree Payouts for automated IMPS/NEFT/UPI salary disbursements.
