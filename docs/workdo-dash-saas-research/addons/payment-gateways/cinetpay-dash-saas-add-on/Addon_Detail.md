# CinetPay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/cinetpay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** CinetPay – Dash SaaS Add-On
- **Headline (H1):** CinetPay Mobile Money Integration for Francophone Africa
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 11 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=CinetPay
- **Add-On Documentation Link:** https://workdo.io/documents/cinetpay-integration-in-dash-saas/

### Product Summary
Supported Country: Ivory Coast, Senegal, Mali, Burkina Faso, Benin, Guinea, Togo, Niger, Cameroon

Supported Currency: XOF, XAF, USD, EUR, GNF, CDF

CinetPay is a leading fintech and digital payment gateway rooted in West Africa, with a strong and growing presence across Francophone African countries. It empowers businesses and developers to accept secure online payments through mobile money, bank cards, and a variety of locally preferred payment methods. Built for flexibility, CinetPay integrates smoothly with websites, mobile applications, and e-commerce platforms, giving African businesses a reliable and efficient way to collect and manage payments in real time.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for CinetPay Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the CinetPay payment gateway. By entering your credentials here, your system can interact directly with CinetPay services to process payments and manage transactions with consistency and reliability. Superadmin and Company accounts use separate integration setups, but both follow a unified structure to ensure consistency. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `cinetpay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, enabling customers to purchase platform plans through a secure and straightforward one-time payment process. Every transaction is reliably processed through CinetPay and updated in real time, ensuring complete accuracy and full financial visibility at every stage.

**Section Visuals:** `cinetpay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a range of business services and customer transactions, including bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through CinetPay using mobile money, bank cards, and other supported local payment methods, all processed securely with real-time tracking and transparent transaction management.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `cinetpay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product screenshots and 2 doc images, CinetPay Settings captures API Key and Site ID cleanly, without a Sandbox toggle or Secret Key input. Notably, the documentation suffers from two glaring template copy-paste leaks: Benefits headings cite Indian 'UPI flows' instead of Francophone Mobile Money (Orange Money/MTN/Wave), and the closing paragraph says 'businesses in Bahrain' (leaked from the Benefit gateway guide).

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `cinetpay-dash-banner.webp` | CinetPay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash-banner.webp) |
| 2 | `feature` | `cinetpay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash1.webp) |
| 3 | `feature` | `cinetpay-dash2.webp` | API Key Settings Page for CinetPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash2.webp) |
| 4 | `feature` | `cinetpay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash3.webp) |
| 5 | `feature` | `cinetpay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/cinetpay-dash/cinetpay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| CinetPay Credentials Setup | Admin enters API Key and Site ID in Settings -> CinetPay Settings and clicks Save | Stores apikey and site_id scoped to Super Admin or Company tenant and activates CinetPay | Displays saved confirmation and reveals CinetPay across configured Francophone Africa modules |
| Seamless Checkout Initialization | Customer selects CinetPay on a Plan, Booking, LMS course, Event, or Beauty Spa Gift Card | Calls POST https://api-checkout.cinetpay.com/v2/payment with apikey, site_id, transaction_id, amount, currency (XOF/XAF/etc.), and notify_url/return_url | Redirects buyer to CinetPay payment_url displaying country-relevant Mobile Money operators (Orange Money, MTN MoMo, Moov, Wave) and bank cards |
| Status Check & Settlement Confirmation | Customer confirms Mobile Money USSD PIN and CinetPay triggers notify_url / return_url | Calls POST /v2/payment/check with apikey, site_id, and transaction_id to validate status === 'ACCEPTED' and exact amount | Marks Dash SaaS order Paid, unlocks tenant plan or confirms booking/event/Gift Card, and emits confirmation receipt |
| Mobile Money Timeout or Card Field Rejection | Customer misses USSD approval window or CinetPay rejects invalid amount multiple / missing card customer metadata | Receives REFUSED or error code from CinetPay API without activating service | Displays clear payment failure alert allowing buyer to retry with another mobile wallet or card |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Huda Al-Jabri** (2025-09-11) : كل شيء يعمل بشكل رائع
- **Huda Al-Jabri** (2025-09-11) : كل شيء يعمل بشكل رائع


---

## 6. Related Add-Ons Featured on Page

- **Box** (`box-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/box-dash-saas-add-on/)
- **Google Forms** (`google-forms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/google-forms-dash-saas-add-on/)
- **google-slides** (`google-slides-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/google-slides-dash-saas-add-on/)
- **API** (`api-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/api-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce XOF/XAF Multiple-of-5 Rounding & Mandatory Card Billing Metadata (`Architecture & API`)
CinetPay strictly rejects XOF/XAF/GNF transactions whose integer amount is not a multiple of 5 (except USD) and requires customer_address, customer_city, customer_country, customer_state, and customer_zip when `channels=ALL` includes cards; enforce pre-flight validation and rounding rules.

### 2. Add Secret Key Field for HMAC-SHA256 x-token Webhook Validation (`Security & Compliance`)
Add CinetPay's Secret Key to Settings and validate the `x-token` HMAC-SHA256 header on `notify_url` POST webhooks alongside mandatory `/v2/payment/check` verification before granting plan or booking access.

### 3. Localize Checkout to French (lang=fr), Surface Mobile Money Operators & Fix Docs (`UX & UI`)
Pass `lang: 'fr'` automatically for Francophone workspaces, allow selecting `channels` (`MOBILE_MONEY`, `CREDIT_CARD`, `WALLET`, `ALL`), and scrub erroneous 'UPI' and 'Bahrain' boilerplate from UI/help docs.

### 4. Wire In-App Dispute Tracking & CinetPay Transfer API for Mobile Money Refunds (`Workflow & Automation`)
Documentation highlights Refund & Dispute Handling; implement operator-aware refund workflows using CinetPay Transfer/Disbursement APIs since West African Mobile Money rails often require outbound payout refunds rather than card reversals.

### 5. Pair CinetPay Collections with CinetPay Mass Transfer for WAEMU/CEMAC Payroll (`Master HRMS Integration`)
In Master HRMS for Ivory Coast, Senegal, Cameroon, and Mali employers, leverage CinetPay's Transfer API to disburse employee salaries and field per-diems directly to Orange Money, MTN MoMo, and Wave wallets in XOF/XAF.
