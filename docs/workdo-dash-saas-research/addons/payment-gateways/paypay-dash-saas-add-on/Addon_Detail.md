# Paypay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/paypay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Paypay – Dash SaaS Add-On
- **Headline (H1):** PayPay QR Code Payment Integration for Japanese Business
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 2 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Paypay
- **Add-On Documentation Link:** https://workdo.io/documents/paypay-payment-gateway/

### Product Summary
Supported Countries: Japan

Supported Currencies: Japanese Yen (JPY)

PayPay is Japan's leading digital wallet payment solution, offering businesses a fast, secure, and modern way to accept payments online. With its massive user base across Japan, PayPay makes it effortless for customers to complete transactions directly from their digital wallet without relying on traditional banking methods. Its seamless integration with WorkDo Dash ensures businesses can manage payments efficiently while delivering a smooth and familiar checkout experience to every customer.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PayPay Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the PayPay payment gateway. By entering your API credentials, your system gains the ability to process payments, verify transactions, and handle all payment operations reliably. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `paypay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is built for managing platform plan purchases. It allows customers to securely complete a one-time payment to activate or upgrade their subscription plan. All transactions are processed through PayPay and updated in real time for accurate and transparent financial tracking.

**Section Visuals:** `paypay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash3.webp))

### 2.3 Payment Management

On the Company side, PayPay enables businesses to efficiently collect payments for a wide range of customer-facing services. From bookings and appointments to beauty and spa services, course purchases (LMS), hotel or room reservations, and other similar services, companies can rely on PayPay’s fast and secure payment processing to keep operations running smoothly. Every transaction is automatically recorded and updated in real time, giving businesses complete control over their financial activity.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `paypay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product showcase screenshots and 2 guide visuals, PayPay presents one of the most complete credential screens in Batch 8—capturing all four core OPA parameters (`PayPay Mode`, `Api Key`, `Secret Key`, `Merchant ID`) across Super Admin and Company (`System Settings`) panels. Because Japanese desktop shoppers frequently scan the PayPay QR using a separate smartphone without returning to the original browser tab, the checkout UX depends heavily on live frontend polling coupled with server-side status verification.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `paypay-dash-banner.webp` | Paypay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash-banner.webp) |
| 2 | `feature` | `paypay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash1.webp) |
| 3 | `feature` | `paypay-dash2.webp` | API Key Settings Page for PayPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash2.webp) |
| 4 | `feature` | `paypay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash3.webp) |
| 5 | `feature` | `paypay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paypay-dash/paypay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| PayPay OPA Credential Setup | Admin selects Sandbox/Live mode and enters API Key, Secret Key, and Merchant ID in PayPay Settings | Stores credentials targeting `stg-api.sandbox.paypay.ne.jp` or `api.paypay.ne.jp` with `X-ASSUME-MERCHANT` header binding | Displays saved confirmation and enables PayPay checkout across JPY-configured modules |
| Dynamic QR / Web Cashier Creation | Customer clicks Pay via PayPay on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Computes PayPay `hmac OPA-Auth` HMAC-SHA256 signature and calls `POST /v2/codes` with unique `merchantPaymentId` and integer JPY amount | Returns PayPay cashier URL / dynamic QR code so customer can authorize in PayPay app |
| Real-Time Wallet Confirmation | Customer approves payment inside PayPay mobile app | Receives PayPay webhook or polls `GET /v2/codes/payments/{merchantPaymentId}` confirming `status === 'COMPLETED'` | Records PayPay `paymentId`, updates Dash SaaS status to Paid automatically, and activates booking or plan |
| QR Expiry or Non-JPY Currency Rejection | Dynamic QR expiry timer elapses unpaid or workspace attempts checkout in non-JPY currency | Receives `EXPIRED` status or currency validation error without fulfilling order | Displays expired/unsupported notice allowing customer to regenerate a fresh PayPay QR code |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Amal Al-Rahimi** (2025-09-16) : The best digital purchase we made
- **Amal Al-Rahimi** (2025-09-16) : The best digital purchase we made


---

## 6. Related Add-Ons Featured on Page

- **Vehicle Trade** (`vehicle-trade-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vehicle-trade-dash-saas-add-on/)
- **Easebuzz** (`easebuzz-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/easebuzz-dash-saas-add-on/)
- **Game Zone** (`game-zone-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/game-zone-dash-saas-add-on/)
- **Notes** (`notes-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/notes-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Cross-Device QR Polling Fallback & Idempotent merchantPaymentId Tracking (`Workflow & Automation`)
Desktop users scanning a PayPay QR on their phone often never trigger the desktop browser's `redirectUrl`. Implement a 3-second frontend status poller backed by `GET /v2/codes/payments/{merchantPaymentId}` plus PayPay webhook verification so desktop checkout screens update instantly upon mobile approval.

### 2. Enforce Strict OPA HMAC-SHA256 Signing, JPY Integer Validation & QR Expiry Guard (`Security & Compliance`)
Strictly enforce `currency === 'JPY'` integer amounts (zero decimals), set explicit QR `expiryDate` timestamps matching booking hold windows, and validate PayPay OPA HMAC-SHA256 epoch/nonce headers against clock skew.

### 3. Support PayPay PreAuth & Continuous Payments (userAuthorizationId) + Refund API (`Architecture & API`)
Integrate PayPay Continuous Payments (`/v1/subscription/payments`) for automated monthly Japanese SaaS plan renewals, Auth/Capture (`/v2/payments/preauthorize`) for hotel/spa booking holds, and `POST /v2/refunds` for instant JPY wallet refunds.

### 4. Render Native Mobile App Deep-Link (WEB_LINK) vs Desktop QR Mode Automatically (`UX & UI`)
Pass `redirectType: 'WEB_LINK'` with mobile deep-link detection so smartphone shoppers launch the PayPay app in one tap while desktop shoppers see an inline scannable QR code with live countdown.

### 5. Japanese Enterprise HRIS Billing, Employee QR Welfare & Qualified Invoice (JCT) Sync (`Master HRMS Integration`)
Connect PayPay into Master HRMS for Japanese organizations to collect JPY HRIS subscriptions and employee cafeteria/event QR payments while stamping Japan Qualified Invoice System (Tekikaku Seikyusho / 10% JCT) registration numbers onto receipts.
